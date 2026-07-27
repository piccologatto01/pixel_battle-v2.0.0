CREATE TABLE IF NOT EXISTS pixels (
    id SERIAL PRIMARY KEY,
    x INTEGER NOT NULL CHECK (x >= 0 AND x < 1000),
    y INTEGER NOT NULL CHECK (y >= 0 AND y < 1000),
    color_hex VARCHAR(7) NOT NULL,
    placed_by VARCHAR(64) NOT NULL,
    placed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pixels_x ON pixels (x);
CREATE INDEX IF NOT EXISTS idx_pixels_y ON pixels (y);
CREATE INDEX IF NOT EXISTS idx_pixels_placed_at ON pixels (placed_at DESC);
