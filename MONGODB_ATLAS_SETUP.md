# MongoDB Atlas connection setup

Use this when the backend fails to connect to MongoDB Atlas (e.g. `querySrv ECONNREFUSED` or login fails with "Database connection unavailable").

## 1. IP Access List (required)

Atlas only allows connections from IPs you add.

- In **Atlas** → **Network Access** → **Add IP Address**
- For local/dev: add **"Allow Access from Anywhere"** (`0.0.0.0/0`) or your current IP
- Save and wait a minute if needed

## 2. Connection string in `server/.env`

- **MONGODB_URI** – Standard connection string from Atlas (Connect → Drivers → Node.js). Format: `mongodb+srv://USER:PASSWORD@cluster....mongodb.net/DATABASE?retryWrites=true&w=majority`
- Encode special characters in the password (e.g. `@` → `%40`, `#` → `%23`)

## 3. If you see `querySrv ECONNREFUSED` (DNS/SRV issue)

**Option A – Use public DNS (recommended first)**

In `server/.env` add or set:

```env
MONGODB_USE_PUBLIC_DNS=1
```

Restart the server and try again.

**Option B – Use Direct connection string**

1. In Atlas: **Connect** → **Drivers** → **Node.js**
2. Choose **"I have a direct connection string"** (or the tab that shows a non-SRV URI)
3. Copy the URI (looks like `mongodb://user:pass@cluster0-shard-00-00.xxx.mongodb.net:27017,...`)
4. In `server/.env` add:

```env
MONGODB_DIRECT_URI=mongodb://user:pass@cluster0-shard-00-00.xxx.mongodb.net:27017,.../RatingAdminLand?ssl=true&authSource=admin
```

(Use your actual username, password, hosts, and database name. Encode special chars in the password.)

5. Restart the server. The app will use `MONGODB_DIRECT_URI` instead of `MONGODB_URI`.

## 4. Verify connection

From project root:

```bash
node server/scripts/verify-mongodb-connection.js
```

If it prints "Connected successfully", the backend can reach Atlas and both admin and user platform logins will work when the server is running.

## 5. Optional: login when MongoDB is down (dev only)

For local development only, you can allow admin login when the DB is unreachable:

```env
ALLOW_DEV_LOGIN_WITHOUT_DB=true
```

Use credentials **admin** / **any**. Disable or remove this in production.
