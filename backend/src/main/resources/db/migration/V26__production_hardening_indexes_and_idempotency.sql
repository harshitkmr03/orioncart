-- Migration V26: Production hardening indexes, password revocation timestamp, and checkout idempotency

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP WITH TIME ZONE;

CREATE TABLE IF NOT EXISTS checkout_idempotency (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    idempotency_key VARCHAR(128) NOT NULL,
    endpoint VARCHAR(64) NOT NULL,
    response_json TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    CONSTRAINT uk_checkout_idempotency_key_user UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_item_order ON order_item(order_id);
CREATE INDEX IF NOT EXISTS idx_order_item_shop ON order_item(shop_id);
CREATE INDEX IF NOT EXISTS idx_product_shop ON product(shop_id);
CREATE INDEX IF NOT EXISTS idx_shop_owner ON shop(shopkeeper_id);
CREATE INDEX IF NOT EXISTS idx_payment_order ON payment(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_provider_payment_id ON payment(provider_payment_id);
CREATE INDEX IF NOT EXISTS idx_review_buyer ON review(buyer_id);
