#!/bin/bash

# FluidJobs.ai Frontend Deployment Script
# This script pulls the latest code and rebuilds the frontend

echo "🚀 Starting FluidJobs.ai Frontend Deployment..."

# Navigate to project directory
cd "$(dirname "$0")"

# Pull latest changes from main branch
echo "📥 Pulling latest changes from GitHub..."
git pull origin main

# Navigate to frontend directory
cd FluidJobs.ai

# Install dependencies (in case there are new ones)
echo "📦 Installing dependencies..."
npm install

# Build the frontend
echo "🔨 Building frontend..."
npm run build

echo "✅ Frontend build complete!"
echo "📝 Next steps:"
echo "   1. If using nginx, restart it: sudo systemctl restart nginx"
echo "   2. If using PM2, restart the backend: pm2 restart all"
echo "   3. Clear browser cache or do a hard refresh (Ctrl+Shift+R)"

