# DocNest - Healthcare Platform 

DocNest is a comprehensive healthcare management platform designed to streamline patient-hospital interactions. It provides a seamless experience for finding hospitals, checking real-time wait times, and booking appointments.

## Key Features

- **Hospital Discovery**: Search for hospitals by location, type (Government/Private), and ratings.
- **Real-time Wait Times**: Automatic prediction of wait times using appointment data and doctor availability.
- **Appointment Booking**: Easy slot picking and booking for various specialties.
- **Symptom Checker**: AI-powered preliminary health assessment based on user-provided symptoms.
- **Blood Bank Integration**: Unified platform for blood request management.
- **User Dashboard**: Personalized dashboards for patients to track their medical history and upcoming visits.

## Technology Stack

- **Frontend**: React (Vite), Tailwind CSS, Lucide Icons, Leaflet (Maps)
- **Backend**: Node.js, Express, Socket.io
- **Database**: MongoDB (Mongoose)
- **Authentication**: Firebase Authentication
- **Deployment**: Configured for Vercel

## Project Structure

```text
DocNest/
├── frontend/             # React client-side application
├── backend/              # Node.js REST API and Socket.io server
├── vercel.json           # Deployment configuration
└── README.md             # Documentation
```

## Run DocNest locally

Use Node.js 24 and npm. The frontend and API have separate lockfiles. From a new terminal run

```sh
git clone https://github.com/sidduP28/DocNest.git
cd DocNest
npm ci --prefix backend
npm ci --prefix frontend
```

### Configure a development environment

Create `backend/.env` with your own development values. Never commit this file.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/docnest
FIREBASE_PROJECT_ID=your-project-id
PORT=5000
```

The backend uses the `docnest` database. For privileged Firebase features set `FIREBASE_ADMIN_SDK_JSON` to the JSON service account value on the server, or use the ignored local `backend/firebase-admin-sdk.json`. The project ID is sufficient for verifying sign-in tokens when no service account is configured. Keep the client and server on the same Firebase project.

Optional server settings include `ADMIN_PASSWORD` for the admin portal, `GEMINI_API_KEY` for the symptom checker, and `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` for uploads. Choose a new, unique admin password. The UI sends up to five messages to the backend, which sends them to Google Gemini. Use fictional test data only. Do not put private credentials in Vite variables.

Create `frontend/.env` with your Firebase web app configuration.

```dotenv
VITE_FIREBASE_API_KEY=your-web-app-key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-storage-bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-web-app-id
```

Enable email/password and Google in Firebase Authentication and add the local and deployment hostnames to authorized domains. Use `VITE_FIREBASE_VAPID_KEY` for web push if needed. Leave `VITE_API_BASE_URL` unset for the local Vite proxy or a same-origin Vercel deployment. Only set it to a trusted API origin when hosting separately. Set `VITE_SOCKET_URL=http://localhost:5000` for local Socket.io. Leave it unset for a Vercel-only deployment.

### Start the two services

In terminal 1, from the repository root, run `npm --prefix backend run dev`. Check [API health](http://localhost:5000/api/health). HTTP 200 means the database responded to a ping. HTTP 503 means you should check the MongoDB URI, connectivity and access rules.

In terminal 2, from the same root, run `npm --prefix frontend run dev`. Open [DocNest](http://localhost:3000). Stop each process with Ctrl+C.

### Check sign-in

- Open `/dashboard` and `/hospital/dashboard` in a private session. Each should redirect to its own login form. Enter a matching account from the configured Firebase project. The profile must also exist in MongoDB.
- An email login needs both steps to succeed. If profile creation was interrupted, repeat registration with the same credentials. A new Google user completes the patient form before entering the dashboard.
- Refresh once, then log out and revisit the dashboard. A session belongs to one tab and one portal. Existing users must sign in again after this update.
- Demo accounts require matching development data in both services. The optional `npm --prefix backend run seed` requires an ignored local service account file and can reset demo passwords and update existing records. Only use it with dedicated test projects.
- The admin portal is at `/admin`. Without `ADMIN_PASSWORD`, admin sign-in is disabled.

### Verify changes

```sh
npm --prefix backend test
node --test frontend/tests/session.test.js
npm --prefix frontend run build
```

The automated tests use stand-ins for Firebase, MongoDB and Gemini. For Vercel, set the applicable environment variables on the project and redeploy. Remove any old `VITE_GEMINI_API_KEY` and rotate a previously exposed key. The root `vercel.json` serves the built frontend and routes API traffic to `api/index.js`. The Socket.io server requires a separate long-running backend.

## License

This project is licensed under the MIT License.
