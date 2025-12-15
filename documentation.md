Gemini Realtime Chatbot Documentation
1. Project Overview
This project is a modern, real-time chatbot application built with React and Node.js, integrating Google's Gemini 2.5 Flash model. It features a responsive, glassmorphism-inspired UI with dark/light mode support and robust conversation management.

2. Technology Stack

Frontend
Framework: React 19.2.1
Build Tool: Vite 6.2.0
Language: TypeScript (ES2022 target)
Styling: TailwindCSS (inferred from utility classes) with custom CSS for glassmorphism
Real-time Communication: Socket.IO Client 4.8.1
Markdown Rendering: react-markdown 10.1.0

Backend
Runtime: Node.js
Server Framework: Express 5.2.1
Real-time Server: Socket.IO 4.8.1
AI Integration: Google GenAI SDK (@google/genai 1.32.0)
Execution: 
tsx
 (TypeScript Execution)

3. Architecture

The application follows a Client-Server architecture:

Frontend (
App.tsx
): Handles UI rendering, user input, and real-time event listeners. It communicates with the backend via both HTTP REST API (for AI requests) and WebSockets (for history and updates).
Backend (
server/index.ts
):
Express Server: Exposes /api/ask endpoint to interact with Gemini API.
Socket.IO Server: Manages real-time connections, broadcasts messages, and syncs conversation state.
Persistence: Uses local JSON files (
server/conversations.json
, 
server/chat_history.json
) to store data.

4. Key Features
Gemini 2.5 Flash Integration: Uses the latest fast and efficient model from Google.
Real-time Messaging: Instant message delivery and updates across clients.
Conversation Management:
Create new chats.
Auto-generated titles based on the first message.
Delete conversations.
Persistent history.
Rich Text Support: AI responses are rendered with Markdown support (code blocks, lists, formatting).
UI/UX:
Glassmorphism Design: Modern, translucent UI elements.
Dark/Light Mode: Toggleable theme with persistent preference.
Responsive: Works on desktop and mobile (with collapsible sidebar).
Single Action Button: Unified input and send button.

5. Project Structure
/
├── .env.local              # Environment variables (GEMINI_API_KEY)
├── App.tsx                 # Main Frontend Component
├── index.html              # HTML Entry point
├── package.json            # Dependencies and Scripts
├── server/
│   ├── index.ts            # Main Backend Logic
│   ├── conversations.json  # Data Store
│   └── chat_history.json   # Legacy Data Store
├── types.ts                # TypeScript Interfaces (Message, Conversation)
├── vite.config.ts          # Vite Configuration
└── tsconfig.json           # TypeScript Configuration

6. Setup & Installation
Prerequisites
Node.js v18+ (Required for fetch support and modern features)
Google Gemini API Key
Installation
Clone the repository.
Install dependencies:
npm install
Create 
.env.local
 in the root directory:
GEMINI_API_KEY=your_api_key_here
Running the Application
You need to run both the frontend and backend servers.

Option 1: Concurrent (Recommended) If a concurrent script is set up (e.g., dev:all), use it. Otherwise run terminals separately.

Option 2: Separate Terminals

Backend:

npm run server
Runs on http://localhost:3001

Frontend:

npm run dev
Runs on http://localhost:3000

7. API Documentation
Internal API
POST /api/ask
Body: { "prompt": "string" }
Response: { "reply": "string" }
Description: Sends user prompt to Gemini API via the backend to secure the API key.
Socket Events
Client -> Server:
chatMessage: Send a new message.
createConversation: Request a new chat.
loadConversation
: Switch active chat.
deleteConversation: Remove a chat.
Server -> Client:
chatMessage: Broadcast new message.
history: Send messages for current chat.
conversations: Send list of all conversations.
currentConversation: Update active chat ID.