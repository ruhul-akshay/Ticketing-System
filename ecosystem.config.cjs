// =============================================================================
//  PM2 Ecosystem — Akshay Support Ticketing System v5
//  Runs 4 Node.js instances on ports 5001-5004.
//
//  Usage:
//    pm2 start ecosystem.config.cjs         # start all 4 instances
//    pm2 reload ecosystem.config.cjs        # zero-downtime rolling restart
//    pm2 save                               # persist across reboots
//    pm2 startup                            # generate systemd service
//    pm2 monit                              # live dashboard
//    pm2 logs                               # tail all logs
// =============================================================================

module.exports = {
  apps: [
    // ── Node instance 1 — port 5001 ───────────────────────────────────────
    {
      name:          'ticketing-node-1',
      script:        './server/index.js',
      cwd:           __dirname,
      interpreter:   'node',
      node_args:     '--experimental-vm-modules',

      // Environment
      env: {
        NODE_ENV:  'production',
        PORT:      5001,
        INSTANCE:  1,
      },
      env_development: {
        NODE_ENV:  'development',
        PORT:      5001,
        INSTANCE:  1,
      },

      // Logging
      out_file:      './logs/node1-out.log',
      error_file:    './logs/node1-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs:    false,

      // Process management
      instances:     1,
      exec_mode:     'fork',          // 'cluster' would share one port — we use fork + nginx LB instead
      autorestart:   true,
      watch:         false,           // Set to ['server/src'] in development if you want hot-reload
      max_memory_restart: '512M',    // Restart if RSS exceeds 512 MB

      // Graceful shutdown
      kill_timeout:  10000,           // ms to wait before SIGKILL after SIGTERM
      listen_timeout: 8000,           // ms PM2 waits for 'ready' signal before giving up
      shutdown_with_message: false,
    },

    // ── Node instance 2 — port 5002 ───────────────────────────────────────
    {
      name:          'ticketing-node-2',
      script:        './server/index.js',
      cwd:           __dirname,
      interpreter:   'node',
      node_args:     '--experimental-vm-modules',

      env: {
        NODE_ENV:  'production',
        PORT:      5002,
        INSTANCE:  2,
      },
      env_development: {
        NODE_ENV:  'development',
        PORT:      5002,
        INSTANCE:  2,
      },

      out_file:      './logs/node2-out.log',
      error_file:    './logs/node2-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs:    false,

      instances:     1,
      exec_mode:     'fork',
      autorestart:   true,
      watch:         false,
      max_memory_restart: '512M',
      kill_timeout:  10000,
      listen_timeout: 8000,
    },

    // ── Node instance 3 — port 5003 ───────────────────────────────────────
    {
      name:          'ticketing-node-3',
      script:        './server/index.js',
      cwd:           __dirname,
      interpreter:   'node',
      node_args:     '--experimental-vm-modules',

      env: {
        NODE_ENV:  'production',
        PORT:      5003,
        INSTANCE:  3,
      },
      env_development: {
        NODE_ENV:  'development',
        PORT:      5003,
        INSTANCE:  3,
      },

      out_file:      './logs/node3-out.log',
      error_file:    './logs/node3-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs:    false,

      instances:     1,
      exec_mode:     'fork',
      autorestart:   true,
      watch:         false,
      max_memory_restart: '512M',
      kill_timeout:  10000,
      listen_timeout: 8000,
    },

    // ── Node instance 4 — port 5004 ───────────────────────────────────────
    {
      name:          'ticketing-node-4',
      script:        './server/index.js',
      cwd:           __dirname,
      interpreter:   'node',
      node_args:     '--experimental-vm-modules',

      env: {
        NODE_ENV:  'production',
        PORT:      5004,
        INSTANCE:  4,
      },
      env_development: {
        NODE_ENV:  'development',
        PORT:      5004,
        INSTANCE:  4,
      },

      out_file:      './logs/node4-out.log',
      error_file:    './logs/node4-err.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs:    false,

      instances:     1,
      exec_mode:     'fork',
      autorestart:   true,
      watch:         false,
      max_memory_restart: '512M',
      kill_timeout:  10000,
      listen_timeout: 8000,
    },
  ],
};
