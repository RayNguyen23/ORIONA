const db = require("../config/db");
const fs = require("fs");
const path = require("path");
const logger = require("../utils/logger");

/**
 * ORIONA MIGRATION SERVICE
 * Automatically checks and creates database tables on server startup
 */

class MigrationService {
  constructor() {
    this.migrationPath = path.join(__dirname, "../migration");
    this.migrations = [];
    this.loadMigrations();
  }

  /**
   * Load all migration files in order
   */
  loadMigrations() {
    const files = fs.readdirSync(this.migrationPath)
      .filter(file => file.endsWith('.sql'))
      .sort(); // Sort alphabetically to ensure order

    this.migrations = files.map(file => ({
      name: file,
      path: path.join(this.migrationPath, file),
      order: parseInt(file.split('_')[0]) || 999
    })).sort((a, b) => a.order - b.order);
  }

  /**
   * Check if database connection is working
   */
  async checkConnection() {
    try {
      const connection = await db.getConnection();
      await connection.ping();
      connection.release();
      logger.info("✅ Database connection successful");
      return true;
    } catch (error) {
      logger.error(`❌ Database connection failed: ${error.message}`);
      logger.error("   Please check your database configuration in .env file:");
      logger.error("   - DB_HOST");
      logger.error("   - DB_USER");
      logger.error("   - DB_PASSWORD");
      logger.error("   - DB_NAME");
      logger.error("   - DB_PORT");
      return false;
    }
  }

  /**
   * Check if a table exists in the database
   */
  async tableExists(tableName) {
    try {
      const [rows] = await db.execute(
        `SELECT COUNT(*) as count 
         FROM information_schema.tables 
         WHERE table_schema = DATABASE() 
         AND table_name = ?`,
        [tableName]
      );
      return rows[0].count > 0;
    } catch (error) {
      logger.error(`Error checking table ${tableName}: ${error.message}`);
      return false;
    }
  }

  /**
   * Extract table name from CREATE TABLE or ALTER TABLE statement
   */
  extractTableName(sql) {
    // Try CREATE TABLE first
    let match = sql.match(/CREATE TABLE (?:IF NOT EXISTS )?`?(\w+)`?/i);
    if (match) return match[1];
    
    // Try ALTER TABLE
    match = sql.match(/ALTER TABLE `?(\w+)`?/i);
    if (match) return match[1];
    
    // Try INSERT INTO
    match = sql.match(/INSERT (?:IGNORE )?INTO `?(\w+)`?/i);
    if (match) return match[1];

    // Try DROP TABLE (return first table name for logging)
    match = sql.match(/DROP TABLE (?:IF EXISTS )?`?(\w+)`?/i);
    if (match) return match[1];

    return null;
  }

  /**
   * Run a single migration file
   */
  async runMigration(migration) {
    try {
      const sql = fs.readFileSync(migration.path, 'utf8');
      const tableName = this.extractTableName(sql);

      if (!tableName) {
        logger.warn(`⚠️  Could not extract table name from ${migration.name}`);
        return false;
      }

      // Check if this is a CREATE TABLE or ALTER TABLE migration
      // Remove comments and whitespace to check the first actual statement
      const sqlWithoutComments = sql
        .split('\n')
        .filter(line => !line.trim().startsWith('--'))
        .join('\n')
        .trim();
      const isAlterTable = sqlWithoutComments.toUpperCase().startsWith('ALTER TABLE');
      const isCreateTable = sqlWithoutComments.toUpperCase().startsWith('CREATE TABLE');
      const isInsert = sqlWithoutComments.toUpperCase().startsWith('INSERT');

      // For CREATE TABLE migrations, check if table already exists
      // ALTER TABLE migrations should always run (they modify existing tables)
      if (isCreateTable && tableName && !isAlterTable) {
        const exists = await this.tableExists(tableName);
        if (exists) {
          logger.info(`✓ Table '${tableName}' already exists, skipping ${migration.name}`);
          return { success: true, skipped: true };
        }
      }

      // Execute migration
      const migrationType = isAlterTable ? 'ALTER' : isCreateTable ? 'CREATE' : isInsert ? 'INSERT' : 'OTHER';
      logger.info(`🔄 Running migration: ${migration.name} (${migrationType}${tableName ? ` - ${tableName}` : ''})`);
      
      const connection = await db.getConnection();
      try {
        // Split SQL into individual statements and execute them one by one
        // This handles multiple ALTER TABLE or INSERT statements in one file
        // First, remove comment-only lines, then split by semicolon
        const lines = sql.split('\n');
        const cleanedLines = lines
          .map(line => {
            // Remove full-line comments
            if (line.trim().startsWith('--')) {
              return '';
            }
            // Remove inline comments (but preserve the line if it has SQL)
            const commentIndex = line.indexOf('--');
            if (commentIndex >= 0) {
              // Check if -- is inside a string (basic check)
              const beforeComment = line.substring(0, commentIndex);
              const singleQuotes = (beforeComment.match(/'/g) || []).length;
              if (singleQuotes % 2 === 0) {
                // Not inside a string, remove comment
                return beforeComment.trim();
              }
            }
            return line;
          })
          .filter(line => line.trim().length > 0);
        
        const cleanedSql = cleanedLines.join('\n');
        const statements = cleanedSql
          .split(';')
          .map(s => s.trim())
          .filter(s => s.length > 0);
        
        for (const statement of statements) {
          if (statement.length > 0) {
            try {
              await connection.query(statement);
            } catch (err) {
              // If it's a duplicate column error, that's okay for ALTER TABLE
              if (err.code === 'ER_DUP_FIELDNAME' || err.message.includes('Duplicate column name')) {
                logger.info(`✓ Column already exists, skipping statement`);
                continue;
              }
              // If index already exists (e.g. re-run 028)
              if (err.code === 'ER_DUP_KEYNAME' || err.message.includes('Duplicate key name')) {
                logger.info(`✓ Index already exists, skipping statement`);
                continue;
              }
              // If it's a duplicate entry error for INSERT IGNORE, that's okay
              if (err.code === 'ER_DUP_ENTRY' && statement.toUpperCase().includes('INSERT IGNORE')) {
                logger.info(`✓ Entry already exists (INSERT IGNORE), skipping`);
                continue;
              }
              // If it's a "column doesn't exist" error for UPDATE statements, that's okay
              // (e.g., trying to sync obj_path with obj_url when obj_url doesn't exist)
              if ((err.code === 'ER_BAD_FIELD_ERROR' || err.message.includes('Unknown column')) 
                  && (statement.toUpperCase().includes('UPDATE') || statement.toUpperCase().includes('SET'))) {
                logger.info(`✓ Column referenced in UPDATE doesn't exist, skipping statement`);
                continue;
              }
              throw err;
            }
          }
        }
        
        // For CREATE TABLE migrations, verify table was created
        if (isCreateTable && tableName && !isAlterTable) {
          const created = await this.tableExists(tableName);
          if (created) {
            logger.info(`✅ Successfully created table '${tableName}' from ${migration.name}`);
            return { success: true, skipped: false };
          } else {
            logger.warn(`⚠️  Migration ${migration.name} executed but table '${tableName}' not found`);
            return { success: false, skipped: false };
          }
        } else {
          // For ALTER TABLE, INSERT, or other migrations, success if no error
          logger.info(`✅ Successfully executed ${migration.name}`);
          return { success: true, skipped: false };
        }
      } catch (err) {
        // Handle various MySQL errors gracefully
        if (err.code === 'ER_TABLE_EXISTS_ERROR' || err.message.includes('already exists')) {
          logger.info(`✓ Table already exists (from ${migration.name})`);
          return { success: true, skipped: true };
        }
        // Handle "Duplicate column name" error for ALTER TABLE
        if (err.code === 'ER_DUP_FIELDNAME' || err.message.includes('Duplicate column name')) {
          logger.info(`✓ Column already exists (from ${migration.name})`);
          return { success: true, skipped: true };
        }
        // If it's a foreign key error, the table was created but FK constraint failed
        if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_CANNOT_ADD_FOREIGN') {
          logger.warn(`⚠️  Foreign key constraint issue in ${migration.name}, but table may exist`);
          if (tableName) {
            const exists = await this.tableExists(tableName);
            if (exists) {
              logger.info(`✓ Table '${tableName}' exists despite FK warning`);
              return { success: true, skipped: false };
            }
          }
        }
        throw err;
      } finally {
        connection.release();
      }
    } catch (error) {
      logger.error(`❌ Migration ${migration.name} failed: ${error.message}`);
      if (error.sql) {
        logger.error(`   SQL: ${error.sql.substring(0, 200)}...`);
      }
      return { success: false, skipped: false };
    }
  }

  /**
   * Run all migrations
   */
  async runAllMigrations() {
    logger.info("📦 Starting database migration check...");
    logger.info(`Found ${this.migrations.length} migration file(s)`);

    let successCount = 0;
    let skipCount = 0;
    let failCount = 0;

    for (const migration of this.migrations) {
      const result = await this.runMigration(migration);
      if (result && result.success) {
        if (result.skipped) {
          skipCount++;
        } else {
          successCount++;
        }
      } else {
        failCount++;
      }
    }

    logger.info(`📊 Migration Summary: ${successCount} created, ${skipCount} skipped, ${failCount} failed`);
    return failCount === 0;
  }

  /**
   * Verify all required tables exist
   */
  async verifyTables() {
    const requiredTables = [
      'users',
      'assets',
      'portfolios',
      'transactions',
      'price_history',
      'bot_trajectories',
      'ghost_events',
      'market_stats',
      'whale_activity',
      'earnings_history'
    ];

    logger.info("🔍 Verifying required tables...");
    const missingTables = [];

    for (const table of requiredTables) {
      const exists = await this.tableExists(table);
      if (exists) {
        logger.info(`✓ Table '${table}' exists`);
      } else {
        logger.warn(`⚠️  Table '${table}' is missing`);
        missingTables.push(table);
      }
    }

    if (missingTables.length === 0) {
      logger.info("✅ All required tables are present");
      return true;
    } else {
      logger.warn(`⚠️  Missing tables: ${missingTables.join(', ')}`);
      return false;
    }
  }

  /**
   * Initialize database - check connection, verify tables, run migrations
   */
  async initialize() {
    logger.info("🚀 Initializing database...");

    // Step 1: Check database connection
    const connected = await this.checkConnection();
    if (!connected) {
      logger.error("❌ Cannot proceed without database connection");
      logger.error("   Please ensure MySQL is running and credentials are correct");
      return false;
    }

    // Step 2: Verify existing tables
    const allTablesExist = await this.verifyTables();

    // Step 3: Always run all migrations (idempotent: CREATE skips if table exists, ALTER skips duplicate columns)
    // This ensures ALTER migrations like 018_add_user_uuid_and_key_status run even when no tables are "missing"
    logger.info("📦 Running migrations (idempotent)...");
    const migrationSuccess = await this.runAllMigrations();
    if (!migrationSuccess) {
      logger.error("❌ Some migrations failed");
      logger.error("   Please check the error messages above and fix any issues");
      return false;
    }
    if (allTablesExist) {
      logger.info("✅ All tables already present; schema updates applied.");
    }

    // Step 4: Final verification
    const finalCheck = await this.verifyTables();
    if (!finalCheck) {
      logger.error("❌ Database initialization incomplete - some tables are still missing");
      logger.error("   Please check migration errors above");
      return false;
    }

    logger.info("✅ Database initialization completed successfully");
    return true;
  }
}

// Export singleton instance
module.exports = new MigrationService();
