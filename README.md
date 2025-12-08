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

## License

Private project

