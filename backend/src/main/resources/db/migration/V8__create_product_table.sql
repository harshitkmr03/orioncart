-- Ensure product inventory table exists (full columns defined in V1 and V13/V25)
CREATE TABLE IF NOT EXISTS product (
  id BIGSERIAL PRIMARY KEY,
  sku VARCHAR(100),
  name VARCHAR(512) NOT NULL,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  price DOUBLE PRECISION NOT NULL DEFAULT 0,
  shop_id BIGINT REFERENCES shop(id) ON DELETE CASCADE
);
