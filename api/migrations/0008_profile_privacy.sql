-- Retire unnecessary private contact metadata without changing identity or profile content.
-- Deploy the updated Worker before applying this migration.
ALTER TABLE account_profiles DROP COLUMN contact_email;
ALTER TABLE account_profiles DROP COLUMN phone;
