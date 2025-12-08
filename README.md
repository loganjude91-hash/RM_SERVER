# Admin Platform Backend

Node.js/Express backend server for the Admin Platform.

## Features

- RESTful API with Express.js
- MongoDB database integration
- JWT authentication
- CORS enabled for frontend integration
- File upload support
- Multiple API endpoints for admin and user platforms

## Prerequisites

- Node.js (v18 or higher)
- MongoDB (local or remote)
- npm or yarn

## Installation

```bash
npm install
```

## Configuration

Create a `.env` file in the root directory:

```env
PORT=3001
MONGODB_URI=mongodb://localhost:27017/RatingAdmin
JWT_SECRET=your-secret-key-here
ALLOWED_ORIGINS=http://localhost:4173,http://localhost:5173
```

## Running the Server

### Development Mode

```bash
npm run dev
```

### Production Mode

```bash
npm start
```

The server will start on port 3001 (or the port specified in `PORT` environment variable).

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/users` - Get default users

### Health Check
- `GET /api/health` - Server health status

### Other Endpoints
- `/api/members` - Member management
- `/api/products` - Product management
- `/api/financial` - Financial operations
- `/api/articles` - Article management
- `/api/events` - Event management
- `/api/authority` - Authority management
- `/api/system` - System settings
- `/api/dashboard` - Dashboard data
- `/api/users` - User management

## Frontend Compatibility

This backend is compatible with:
- **Admin Platform Frontend** (React + Vite)
- **UserPlatform Frontend** (React application)

Both frontends can connect to this backend API.

## Database

The backend connects to MongoDB. Default database: `RatingAdmin`

## Security

- Environment variables are excluded from repository
- User uploads are stored locally (not in repository)
- JWT tokens for authentication
- CORS configured for allowed origins

## Render Deployment

This backend is configured for deployment on Render.com.

### Render Setup Steps:

1. **Connect Repository:**
   - Go to Render Dashboard
   - Create new Web Service
   - Connect to: `https://github.com/loganjude91-hash/ADMIN-Platform-Backend.git`
   - Branch: `master`

2. **Configure Environment Variables in Render:**
   - `PORT` = `10000` (Render sets this automatically, but you can override)
   - `MONGODB_URI` = Your MongoDB connection string (MongoDB Atlas or local)
   - `JWT_SECRET` = Your secret key for JWT tokens
   - `ALLOWED_ORIGINS` = Comma-separated list of frontend URLs:
     - Admin Frontend: `https://your-admin-frontend.onrender.com`
     - UserPlatform: `https://your-userplatform.onrender.com`
     - Local dev: `http://localhost:4173,http://localhost:5173`

3. **Build & Start Commands:**
   - Build Command: `npm install`
   - Start Command: `npm start`

4. **After Deployment:**
   - Update frontend API base URL to point to Render backend URL
   - Test health endpoint: `https://your-backend.onrender.com/api/health`

### Frontend Integration:

After deploying to Render, update the frontend API configuration:

**Admin Frontend (`client/src/utils/apiBase.js`):**
```javascript
export const getApiBaseUrl = () => {
  return process.env.VITE_API_URL || 'https://your-backend.onrender.com';
};
```

**UserPlatform:**
Update the API base URL in UserPlatform configuration to point to the Render backend.

## License

Private project

