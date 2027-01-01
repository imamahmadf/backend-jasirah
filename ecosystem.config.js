module.exports = {
  apps: [
    {
      name: "backend",
      script: "src/index.js",
      cwd: __dirname,
      autorestart: true,
      watch: false,
      restart_delay: 3000,
      env_production: {
        NODE_ENV: "production",
      },
    },
  ],
};
