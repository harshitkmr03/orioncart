-- Migration V25: Tier A, B, and C extensions
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints tc
        WHERE tc.table_schema = 'public' AND tc.table_name = 'users'
          AND tc.constraint_type = 'CHECK' AND tc.constraint_name = 'users_role_check'
    ) THEN
        ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_role_check;
    END IF;

    ALTER TABLE public.users
      ADD CONSTRAINT users_role_check CHECK (role IN ('CUSTOMER','BUYER','CONSUMER','SHOPKEEPER','SELLER','ADMIN','DRIVER'));
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'V25__tier_abc_extensions role check ignored: %', SQLERRM;
END$$;

CREATE TABLE IF NOT EXISTS customer_addresses (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label VARCHAR(50) NOT NULL DEFAULT 'Home',
    full_name VARCHAR(255),
    phone VARCHAR(50),
    address_line VARCHAR(500) NOT NULL,
    city VARCHAR(120),
    state VARCHAR(120),
    zip_code VARCHAR(30),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON customer_addresses(user_id);

ALTER TABLE product ADD COLUMN IF NOT EXISTS unit_label VARCHAR(50);
ALTER TABLE product ADD COLUMN IF NOT EXISTS mrp DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS stock_alert_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT NOT NULL REFERENCES product(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notified_at TIMESTAMP,
    UNIQUE(product_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_stock_alert_product ON stock_alert_subscriptions(product_id);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS awb_number VARCHAR(100);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_url VARCHAR(500);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_id BIGINT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_name VARCHAR(255);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_phone VARCHAR(50);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_latitude DOUBLE PRECISION;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_longitude DOUBLE PRECISION;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMP;

ALTER TABLE shop ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT TRUE;
