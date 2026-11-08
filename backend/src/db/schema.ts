/**
 * Database schema for MySQL 8+ and MariaDB 10.4+ (the MariaDB bundled with XAMPP 8.2).
 *
 * `migrate()` applies these in order and records each in `schema_migrations`.
 * Append new migrations; never edit one that has already run. MySQL commits
 * DDL statement by statement, so write every statement to be safe to re-run.
 *
 * Money columns are integer centavos (`*_cents`). DATETIME(3) columns hold UTC.
 */

const table = (definition: string) =>
  `${definition.trim()} ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`;

/**
 * A statement that may already have taken effect when a migration is re-run after
 * an interruption (MySQL commits DDL statement by statement). Errors whose numbers
 * are listed in `alreadyDone` mean exactly that, and are skipped.
 */
export type Statement = string | { sql: string; alreadyDone: readonly number[] };

export const MIGRATIONS: readonly (readonly Statement[])[] = [
  // 1 — initial schema
  [
    table(`
      CREATE TABLE IF NOT EXISTS users (
        id             VARCHAR(36)  NOT NULL,
        name           VARCHAR(120) NOT NULL,
        email          VARCHAR(255) NOT NULL,
        role           VARCHAR(16)  NOT NULL,
        phone          VARCHAR(40)  NOT NULL DEFAULT '',
        active         TINYINT(1)   NOT NULL DEFAULT 1,
        password_hash  VARCHAR(255) NOT NULL,
        token_version  INT          NOT NULL DEFAULT 0,
        created_at     DATETIME(3)  NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY users_email (email),
        CONSTRAINT users_role CHECK (role IN ('owner', 'cashier', 'rider', 'customer')),
        CONSTRAINT users_active CHECK (active IN (0, 1))
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS customers (
        id                    VARCHAR(36)  NOT NULL,
        user_id               VARCHAR(36)  NULL,
        name                  VARCHAR(120) NOT NULL,
        phone                 VARCHAR(40)  NOT NULL DEFAULT '',
        address               VARCHAR(300) NOT NULL DEFAULT '',
        credit_balance_cents  BIGINT       NOT NULL DEFAULT 0,
        credit_limit_cents    BIGINT       NOT NULL DEFAULT 0,
        last_order_at         DATETIME(3)  NULL,
        created_at            DATETIME(3)  NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY customers_user (user_id),
        KEY customers_name (name),
        CONSTRAINT customers_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT customers_balance CHECK (credit_balance_cents >= 0),
        CONSTRAINT customers_limit CHECK (credit_limit_cents >= 0)
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS products (
        id                   VARCHAR(36)  NOT NULL,
        name                 VARCHAR(120) NOT NULL,
        unit                 VARCHAR(40)  NOT NULL,
        price_cents          BIGINT       NOT NULL,
        stock                INT          NOT NULL,
        low_stock_threshold  INT          NOT NULL DEFAULT 0,
        created_at           DATETIME(3)  NOT NULL,
        PRIMARY KEY (id),
        CONSTRAINT products_price CHECK (price_cents >= 0),
        CONSTRAINT products_stock CHECK (stock >= 0),
        CONSTRAINT products_threshold CHECK (low_stock_threshold >= 0)
      )`),

    // Audit trail for every change to stock on hand.
    table(`
      CREATE TABLE IF NOT EXISTS stock_movements (
        id          VARCHAR(36)  NOT NULL,
        product_id  VARCHAR(36)  NOT NULL,
        delta       INT          NOT NULL,
        reason      VARCHAR(200) NOT NULL,
        ref_type    VARCHAR(16)  NULL,
        ref_id      VARCHAR(36)  NULL,
        user_id     VARCHAR(36)  NULL,
        created_at  DATETIME(3)  NOT NULL,
        PRIMARY KEY (id),
        KEY stock_movements_product (product_id, created_at),
        KEY stock_movements_ref (ref_id),
        CONSTRAINT stock_movements_product_fk FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
        CONSTRAINT stock_movements_user_fk FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS orders (
        id              VARCHAR(36)  NOT NULL,
        reference       VARCHAR(20)  NOT NULL,
        created_at      DATETIME(3)  NOT NULL,
        customer_id     VARCHAR(36)  NOT NULL,
        customer_name   VARCHAR(120) NOT NULL,
        address         VARCHAR(300) NOT NULL,
        notes           VARCHAR(500) NOT NULL DEFAULT '',
        total_cents     BIGINT       NOT NULL,
        status          VARCHAR(20)  NOT NULL,
        payment_method  VARCHAR(20)  NOT NULL,
        paid            TINYINT(1)   NOT NULL DEFAULT 0,
        eta_minutes     INT          NULL,
        PRIMARY KEY (id),
        UNIQUE KEY orders_reference (reference),
        KEY orders_customer (customer_id, created_at),
        CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id),
        CONSTRAINT orders_total CHECK (total_cents >= 0),
        CONSTRAINT orders_status CHECK (status IN ('pending', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),
        CONSTRAINT orders_payment CHECK (payment_method IN ('cash', 'gcash_manual', 'utang')),
        CONSTRAINT orders_paid CHECK (paid IN (0, 1))
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS order_items (
        order_id     VARCHAR(36)  NOT NULL,
        position     INT          NOT NULL,
        product_id   VARCHAR(36)  NOT NULL,
        name         VARCHAR(120) NOT NULL,
        qty          INT          NOT NULL,
        price_cents  BIGINT       NOT NULL,
        PRIMARY KEY (order_id, position),
        CONSTRAINT order_items_order_fk FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
        CONSTRAINT order_items_qty CHECK (qty > 0),
        CONSTRAINT order_items_price CHECK (price_cents >= 0)
      )`),

    // Every completed transaction: POS walk-ins, and delivery orders once delivered.
    table(`
      CREATE TABLE IF NOT EXISTS sales (
        id                 VARCHAR(36)  NOT NULL,
        reference          VARCHAR(20)  NOT NULL,
        created_at         DATETIME(3)  NOT NULL,
        cashier_id         VARCHAR(36)  NULL,
        cashier_name       VARCHAR(120) NOT NULL,
        customer_id        VARCHAR(36)  NULL,
        customer_name      VARCHAR(120) NOT NULL,
        total_cents        BIGINT       NOT NULL,
        amount_paid_cents  BIGINT       NOT NULL,
        payment_method     VARCHAR(20)  NOT NULL,
        channel            VARCHAR(20)  NOT NULL,
        order_id           VARCHAR(36)  NULL,
        PRIMARY KEY (id),
        UNIQUE KEY sales_reference (reference),
        UNIQUE KEY sales_order (order_id),
        KEY sales_created_at (created_at),
        CONSTRAINT sales_cashier_fk FOREIGN KEY (cashier_id) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT sales_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL,
        CONSTRAINT sales_order_fk FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE SET NULL,
        CONSTRAINT sales_total CHECK (total_cents >= 0),
        CONSTRAINT sales_amount_paid CHECK (amount_paid_cents >= 0),
        CONSTRAINT sales_payment CHECK (payment_method IN ('cash', 'gcash_manual', 'utang')),
        CONSTRAINT sales_channel CHECK (channel IN ('walk_in', 'delivery'))
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS sale_items (
        sale_id      VARCHAR(36)  NOT NULL,
        position     INT          NOT NULL,
        product_id   VARCHAR(36)  NOT NULL,
        name         VARCHAR(120) NOT NULL,
        qty          INT          NOT NULL,
        price_cents  BIGINT       NOT NULL,
        PRIMARY KEY (sale_id, position),
        CONSTRAINT sale_items_sale_fk FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE CASCADE,
        CONSTRAINT sale_items_qty CHECK (qty > 0),
        CONSTRAINT sale_items_price CHECK (price_cents >= 0)
      )`),

    // Utang ledger. balance_after_cents snapshots the running balance.
    table(`
      CREATE TABLE IF NOT EXISTS credit_entries (
        id                   VARCHAR(36)  NOT NULL,
        customer_id          VARCHAR(36)  NOT NULL,
        created_at           DATETIME(3)  NOT NULL,
        type                 VARCHAR(10)  NOT NULL,
        amount_cents         BIGINT       NOT NULL,
        note                 VARCHAR(200) NOT NULL,
        balance_after_cents  BIGINT       NOT NULL,
        created_by           VARCHAR(36)  NULL,
        PRIMARY KEY (id),
        KEY credit_entries_customer (customer_id, created_at),
        CONSTRAINT credit_entries_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE,
        CONSTRAINT credit_entries_user_fk FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT credit_entries_type CHECK (type IN ('charge', 'payment')),
        CONSTRAINT credit_entries_amount CHECK (amount_cents > 0),
        CONSTRAINT credit_entries_balance CHECK (balance_after_cents >= 0)
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS deliveries (
        id                 VARCHAR(36)  NOT NULL,
        order_id           VARCHAR(36)  NOT NULL,
        sequence           INT          NOT NULL DEFAULT 0,
        phone              VARCHAR(40)  NOT NULL DEFAULT '',
        landmark           VARCHAR(500) NULL,
        status             VARCHAR(20)  NOT NULL,
        rider_id           VARCHAR(36)  NULL,
        scheduled_for      DATETIME(3)  NOT NULL,
        collected_cents    BIGINT       NOT NULL DEFAULT 0,
        collection_method  VARCHAR(20)  NULL,
        updated_at         DATETIME(3)  NOT NULL,
        PRIMARY KEY (id),
        UNIQUE KEY deliveries_order (order_id),
        KEY deliveries_schedule (scheduled_for),
        KEY deliveries_rider (rider_id, scheduled_for),
        CONSTRAINT deliveries_order_fk FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
        CONSTRAINT deliveries_rider_fk FOREIGN KEY (rider_id) REFERENCES users (id) ON DELETE SET NULL,
        CONSTRAINT deliveries_status CHECK (status IN ('assigned', 'in_transit', 'delivered', 'failed')),
        CONSTRAINT deliveries_collected CHECK (collected_cents >= 0)
      )`),

    table(`
      CREATE TABLE IF NOT EXISTS filters (
        id                VARCHAR(36)  NOT NULL,
        name              VARCHAR(120) NOT NULL,
        installed_at      DATETIME(3)  NOT NULL,
        liters_processed  INT          NOT NULL DEFAULT 0,
        lifespan_liters   INT          NOT NULL,
        PRIMARY KEY (id),
        CONSTRAINT filters_used CHECK (liters_processed >= 0),
        CONSTRAINT filters_lifespan CHECK (lifespan_liters > 0)
      )`),

    // An acknowledged alert stays hidden until its condition clears or escalates.
    table(`
      CREATE TABLE IF NOT EXISTS alert_acks (
        alert_key  VARCHAR(80)  NOT NULL,
        acked_at   DATETIME(3)  NOT NULL,
        acked_by   VARCHAR(36)  NULL,
        PRIMARY KEY (alert_key),
        CONSTRAINT alert_acks_user_fk FOREIGN KEY (acked_by) REFERENCES users (id) ON DELETE SET NULL
      )`),

    // Sequential human-readable references (AQ-10231, ORD-4471).
    table(`
      CREATE TABLE IF NOT EXISTS counters (
        name   VARCHAR(40) NOT NULL,
        value  BIGINT      NOT NULL,
        PRIMARY KEY (name)
      )`),
  ],

  // 2 — station contact details, edited by the owner and shown in the customer footer
  [
    table(`
      CREATE TABLE IF NOT EXISTS station_settings (
        id          TINYINT       NOT NULL,
        phone       VARCHAR(40)   NOT NULL DEFAULT '',
        email       VARCHAR(255)  NOT NULL DEFAULT '',
        address     VARCHAR(300)  NOT NULL DEFAULT '',
        hours       VARCHAR(120)  NOT NULL DEFAULT '',
        updated_at  DATETIME(3)   NOT NULL,
        updated_by  VARCHAR(36)   NULL,
        PRIMARY KEY (id),
        CONSTRAINT station_settings_single_row CHECK (id = 1),
        CONSTRAINT station_settings_user_fk FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
      )`),
  ],

  // 3 — product photos the owner uploads. Kept in the database, not on disk, so they
  // survive redeploys on hosts whose disks are wiped, and are in every backup. A
  // separate table keeps the product list queries light.
  [
    table(`
      CREATE TABLE IF NOT EXISTS product_images (
        product_id    VARCHAR(36)   NOT NULL,
        content_type  VARCHAR(20)   NOT NULL,
        data          MEDIUMBLOB    NOT NULL,
        updated_at    DATETIME(3)   NOT NULL,
        updated_by    VARCHAR(36)   NULL,
        PRIMARY KEY (product_id),
        CONSTRAINT product_images_type CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
        CONSTRAINT product_images_product_fk FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
        CONSTRAINT product_images_user_fk FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
      )`),
  ],

  // 4 - customers can cancel an order before the rider sets off. The stop gets its own
  // "cancelled" status (not "failed": nobody failed), and the reason is kept.
  [
    table(`
      CREATE TABLE IF NOT EXISTS order_cancellations (
        order_id      VARCHAR(36)   NOT NULL,
        reason        VARCHAR(200)  NOT NULL DEFAULT '',
        cancelled_at  DATETIME(3)   NOT NULL,
        cancelled_by  VARCHAR(36)   NULL,
        PRIMARY KEY (order_id),
        CONSTRAINT order_cancellations_order_fk FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
        CONSTRAINT order_cancellations_user_fk FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE SET NULL
      )`),
    // Swap the status rule for one that also allows "cancelled". Safe to re-run: a rule
    // already dropped (MariaDB 1091, MySQL/TiDB 3940) or already added (1826 / 3822) is skipped.
    {
      sql: "ALTER TABLE deliveries DROP CONSTRAINT deliveries_status",
      alreadyDone: [1091, 3940],
    },
    {
      sql: "ALTER TABLE deliveries ADD CONSTRAINT deliveries_status CHECK (status IN ('assigned', 'in_transit', 'delivered', 'failed', 'cancelled'))",
      alreadyDone: [1826, 3822],
    },
  ],
];
