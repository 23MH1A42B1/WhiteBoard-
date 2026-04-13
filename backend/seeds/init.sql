CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS boards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) DEFAULT 'Untitled Board',
    objects JSONB DEFAULT '[]'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    image VARCHAR(255)
);

-- Seed with at least the test user
INSERT INTO users (id, email, name, image)
VALUES ('00000000-0000-0000-0000-000000000001', 'testuser@example.com', 'Test User', 'https://via.placeholder.com/150') ON CONFLICT (email) DO NOTHING;
