# ConnectX

ConnectX is a college-level mobile messaging app built with Expo and a small Express API. The project keeps authentication, conversations, messages, and media on the existing Node/MongoDB stack.

## Features

- Email/password signup and login with bcrypt password hashes and JWT sessions; Google OAuth browser sign-in is available when configured.
- Editable profiles, user search, private conversations, and duplicate private-chat prevention.
- Persistent text/media messages, paging, replies, deletion by sender, reactions, unread/read/delivered state, typing, and Socket.IO updates.
- Group creation, member management, group details, and admin-only rename/add/remove operations.
- User blocking for private conversations, local mute and notification preferences, and persisted light/dark theme.
- Gallery image/document selection, preview, size/type checks, and authenticated Cloudinary upload.

## Technology

- Mobile: React Native, Expo SDK 58, Expo Go, JavaScript, React Navigation, Axios, AsyncStorage, SecureStore, Socket.IO client.
- Backend: Node.js, Express, MongoDB Atlas, Mongoose, Socket.IO, JWT, bcryptjs, Google OAuth, Cloudinary.

## Project layout

```text
App.js                 Navigation and providers
src/api/               Axios, auth, people, messages, sockets, preferences
src/components/        Reusable chat, form, avatar, and settings components
src/context/           Auth session context
src/screens/           Auth, chats, contacts, groups, profile, settings
src/theme.js           Theme values and persisted theme provider
backend/models/        User, Conversation, Message, Google login code
backend/routes/        Auth, users, conversations, media upload
backend/socket.js      Authenticated Socket.IO handlers
backend/test/          Node integration/unit tests
```

## Install

From the project root:

```sh
npm install
```

For the backend:

```sh
cd backend
npm install
```

## Environment configuration

Copy `.env.example` to `.env` in the root and `backend/.env.example` to `backend/.env`. Replace placeholders locally; never commit populated environment files.

Root `.env`:

- `EXPO_PUBLIC_API_URL`: API base URL, including `/api`. Use `http://localhost:3000/api` for Expo Web in the same machine's browser. For Expo Go on a phone, use the computer's reachable LAN address, for example `http://192.168.1.23:3000/api`.
- `EXPO_PUBLIC_API_URL_NATIVE` (optional): explicit native device API base URL if it differs from the web URL.

Backend `backend/.env`:

- `PORT`: HTTP port, normally `3000`.
- `MONGODB_URI`: MongoDB Atlas connection string. Create a database user, allow the development machine in Atlas Network Access, and keep this URI private.
- `JWT_SECRET`: random secret of at least 32 characters.
- `JWT_EXPIRES_IN`: JWT lifetime, such as `1d`.
- `GOOGLE_WEB_CLIENT_ID`, `GOOGLE_WEB_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`: OAuth web client details. In Google Cloud Console enable the Google identity/OAuth consent configuration and register the backend callback URL as an authorized redirect URI. The mobile app opens the backend's Google authorization flow; the client secret stays on the backend.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: Cloudinary credentials used only by the backend.

The committed example files contain placeholders only. Expo public variables are bundled into the client and must never contain secrets.

## Start the backend

```sh
cd backend
npm start
```

The API listens on `0.0.0.0:$PORT` (default `3000`). Check `GET http://localhost:3000/api/health`; a missing database URI lets the server start, but database-backed routes need a successful Atlas connection.

## Start the mobile app / Expo Go

In another terminal, from the project root:

```sh
npm start
```

Open the QR code with Expo Go. For a physical phone, configure the root API URL using the computer's LAN IP and ensure both devices can reach each other. Expo Web can use `localhost` when the browser and backend run on the same computer. After changing Expo environment values, restart Metro with its cache cleared (`npx expo start -c`).

The project uses Expo Go for development (`npm start` runs `expo start --go`). Message notifications are local notifications on the device. Remote push notification registration is not configured.

## API overview

All application APIs are under `/api`:

- Health: `GET /health`.
- Auth: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`; Google browser flow: `/auth/google/start`, `/auth/google/callback`, `POST /auth/google/exchange`.
- Users: `PATCH /users/me`, `GET /users/search?q=...`, `GET /users/blocked`, `GET /users/:userId`, `POST /users/:userId/block`, `DELETE /users/:userId/block`.
- Conversations: `POST /conversations/private`, `GET /conversations`, `POST /conversations/groups`, group detail/member/rename endpoints under `/conversations/groups/:conversationId`, and message history/send/delete/read endpoints under `/conversations/:conversationId`.
- Media: authenticated `POST /uploads` with multipart field `file` and a conversation ID.

Protected routes require `Authorization: Bearer <JWT>`. Private and group history and message actions check conversation membership. Blocking prevents private-chat creation and message access while retaining existing history.

## Socket.IO

The client authenticates with the app JWT. The server verifies membership before joining `conversation:<id>` rooms. Main events include `conversation:join`, `conversation:leave`, `conversation:read`, `message:send`, `message:new`, `message:status`, `message:delivered`, `messages:read`, `typing:start`, `typing:stop`, `typing:update`, `message:react`, `message:reaction`, `message:delete`, `message:deleted`, `conversation:unread`, and `presence:update`. REST endpoints remain available for history and offline sends.

When enabled, message notifications are scheduled locally on the device for incoming messages while the app is running. Remote push delivery while the app is closed is not configured.

## Data models

- `User`: name/email, optional password hash or Google ID, profile fields, block list, last-seen timestamp; Mongoose timestamps enabled.
- `Conversation`: `private` or `group`, participant IDs, optional title, creator/admin IDs, and an indexed private pair key; timestamps enabled.
- `Message`: conversation/sender, text or media metadata, client send ID, reply reference, delivery/read IDs, reactions, and timestamps.

## Testing

Run backend automated tests with `cd backend && npm test`. Tests use local fake data/models and temporary localhost servers; they do not require real Atlas, Google, or Cloudinary credentials. Root checks include `npx expo-doctor` and `npx expo export --platform android`.

The backend suite uses fake models and temporary local listeners; it does not create production accounts. Native-device testing is still required for Google OAuth, Cloudinary uploads, live-device Socket.IO, permission prompts, and navigation/layout. Local message notifications are supported in Expo Go. Remote push notifications are not configured.

## Deploy the backend to Render

This repository is a monorepo: the Express service lives under `backend/`. Configure the existing Render **Web Service** with:

- Root Directory: `backend`
- Build Command: `npm ci`
- Start Command: `npm start` (`node server.js`)
- Health Check Path: `/api/health`

The service must deploy the repository branch/commit that contains `backend/server.js`. That file registers the health route and mounts `/api/auth`, `/api/auth/google`, `/api/users`, `/api/conversations`, and `/api/uploads`. If Render starts another app or serves an older commit, the ConnectX endpoints return 404. The health endpoint returns HTTP 503 when MongoDB is disconnected, so Render will not consider a database-disconnected deployment healthy. Set `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, the Google OAuth values, and Cloudinary values in the Render dashboard; never put them in `render.yaml` or the mobile app. Configure MongoDB Atlas network access for the Render service's outbound IPs.

## Android APK and iOS distribution builds

The EAS production profile in `eas.json` creates an installable Android APK and an iOS App Store build. The configured Android package and iOS bundle identifier are `com.anshulagarwal.connectx`; confirm that the identifiers are available in your Play Console and Apple Developer account before publishing. The Expo SDK and React Native versions are unchanged.

Before building:

1. Deploy the backend to a public HTTPS host, configure its Atlas, JWT, Google, and Cloudinary environment variables on that host, and verify its `/api/health` endpoint. The current root `.env` uses `https://chat-app-mobile-app-1.onrender.com/api`; use a LAN IP for Expo Go when testing a local backend from a physical phone.
2. Install/link EAS with `npx eas-cli login` and `npx eas-cli init` from the project root.
3. Set `EXPO_PUBLIC_API_URL=https://chat-app-mobile-app-1.onrender.com/api` in the EAS `production` environment. This URL is bundled into the mobile app and is public; never store backend secrets in it. The existing Socket.IO client derives its secure `wss` endpoint from the same HTTPS API origin.
4. Run `npx eas-cli build --platform android --profile production` for the APK. EAS supplies Android signing for the build; the resulting build page contains the APK download link. Download the APK onto an Android device, allow installation from the browser/files app when prompted, then open the downloaded APK to install.
5. For iOS, set up an Apple Developer account and provide Apple credentials to EAS when prompted. Run `npx eas-cli build --platform ios --profile production`; this creates a signed App Store/TestFlight IPA when signing is configured. To distribute through TestFlight, create/configure the app record in App Store Connect and upload/submit the EAS build with Apple's required metadata. An IPA requires valid signing and is not a universal sideloadable iPhone installer.

This workspace is linked to EAS project `@anshul_1577/connectx`. The public Render health endpoint was verified at `https://chat-app-mobile-app-1.onrender.com/api/health`. The public API URL must end in `/api`; it contains no secret. The local root `.env` is for development only.

## Screenshots

Add screenshots of Login, Chats, Chat, Groups, Profile, and Settings here when available.
