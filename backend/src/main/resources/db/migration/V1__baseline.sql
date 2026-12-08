-- Flyway baseline migration for OrionCart
-- Ensures clean-room PostgreSQL + PostGIS initialization of core domain tables

CREATE TABLE IF NOT EXISTS app_meta (
  id SERIAL PRIMARY KEY,
  key_name VARCHAR(100) NOT NULL UNIQUE,
  value_text TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50),
  name VARCHAR(255),
  shop_name VARCHAR(255),
  phone_verified BOOLEAN DEFAULT FALSE,
  referral_code VARCHAR(32) UNIQUE,
  password_changed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS shop (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description VARCHAR(1000),
  category VARCHAR(100),
  address VARCHAR(500),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  image_url VARCHAR(500),
  open_time VARCHAR(10) DEFAULT '09:00',
  close_time VARCHAR(10) DEFAULT '21:00',
  is_open BOOLEAN DEFAULT TRUE,
  verified BOOLEAN DEFAULT TRUE,
  shopkeeper_id BIGINT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS product (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(512) NOT NULL,
  description VARCHAR(2000),
  category VARCHAR(255),
  sku VARCHAR(100),
  price DOUBLE PRECISION NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER DEFAULT 5,
  last_stock_update_at TIMESTAMP,
  image_url VARCHAR(500),
  unit_label VARCHAR(50),
  mrp DOUBLE PRECISION,
  shop_id BIGINT NOT NULL REFERENCES shop(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  customer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  fulfillment_type VARCHAR(50),
  delivery_address VARCHAR(500),
  delivery_latitude DOUBLE PRECISION,
  delivery_longitude DOUBLE PRECISION,
  schedule_time VARCHAR(255),
  scheduled_slot VARCHAR(255),
  contact_name VARCHAR(255),
  contact_phone VARCHAR(50),
  delivery_partner VARCHAR(100),
  subtotal_amount DOUBLE PRECISION DEFAULT 0,
  tax_amount DOUBLE PRECISION DEFAULT 0,
  delivery_charge DOUBLE PRECISION DEFAULT 0,
  coupon_code VARCHAR(50),
  discount_amount DOUBLE PRECISION DEFAULT 0,
  loyalty_points_redeemed INTEGER DEFAULT 0,
  note VARCHAR(1000),
  payment_method VARCHAR(50),
  payment_status VARCHAR(50),
  awb_number VARCHAR(100),
  tracking_url VARCHAR(500),
  driver_id BIGINT,
  driver_name VARCHAR(255),
  driver_phone VARCHAR(50),
  driver_latitude DOUBLE PRECISION,
  driver_longitude DOUBLE PRECISION,
  dispatched_at TIMESTAMP,
  status VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS order_item (
  id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES product(id) ON DELETE SET NULL,
  shop_id BIGINT,
  quantity INTEGER NOT NULL,
  price DOUBLE PRECISION NOT NULL
);
