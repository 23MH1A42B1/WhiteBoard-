# Real-Time Collaborative Whiteboard

A production-ready, full-stack collaborative whiteboard platform that enables multiple users to draw, brainstorm, and work together in real-time. Built with a modern tech stack centered completely around a sleek dark-mode glassmorphic UI.

## 🚀 Features

### Interactive Workspace
* **Real-time Sync**: Drawing paths, shapes, text, and cursor movements are broadcasted globally across all client browsers within milliseconds using WebSockets.
* **Smart Dashboard**: Create, name, save, and delete boards on a per-user basis. Track your object footprint per board inside dynamic UI thumbnails.
* **Rich Tools**:
  * **Freehand Pen & Eraser**: Dynamic sizes and multi-color choices.
  * **Primitive Shapes**: Create rectangles, circles, and perfect lines/arrows. Shapes apply transparent fills naturally.
  * **Text Input**: Type and format typography directly onto the canvas.
  * **Image Uploads**: Drag & drop UI or native file-picker to paste graphics onto the board.
* **Canvas Controls**: Dotted-grid toggles, zoom/pan navigation controls, and comprehensive Undo/Redo tracking.

### Tech Stack / Architecture
* **Frontend UI**: React, Vite, Fabric.js (Canvas Engine), Lucide React (Icons), Vanilla CSS (Custom tokens & animations).
* **Backend API**: Node.js, Express.js.
* **Real-time Communication**: Socket.io.
* **Database**: PostgreSQL 13.
* **Infrastructure**: Completely containerized via Docker and Docker Compose.

## 📦 Getting Started

### Prerequisites
Make sure you have [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed on your machine. All dependencies are handled automatically by the Docker context.

### Installation

1. **Clone the repository:**
   ```bash
   git clone <your-repository-url>
   cd Whiteboard
   ```

2. **Setup Environment Variables:**
   A `.env.example` file is provided. Create a `.env` file in the root directory:
   ```bash
   cp .env.example .env
   ```
   *Make sure your `VITE_BACKEND_URL` is set to `http://localhost:3001` or your production domain.*

3. **Deploy the Containers:**
   Launch the entire stack (Database, Backend API, Frontend Server) with a single command:
   ```bash
   docker-compose up -d --build
   ```

4. **Access the App:**
   * Frontend: Open your browser to `http://localhost:3000`
   * Backend API: Running on `http://localhost:3001`

*(Note: The PostgreSQL database will securely execute seed `.sql` files on startup to construct the `boards` and `users` tables automatically).*

## ⌨️ Keyboard Shortcuts
Maximize your productivity on the canvas using these quick bindings:

| Key | Action |
| --- | --- |
| `V` | Select Tool |
| `P` | Pen Drawing Tool |
| `E` | Eraser |
| `R` | Rectangle Shape |
| `C` | Circle / Ellipse Shape |
| `L` | Straight Line Tool |
| `A` | Arrow Tool |
| `T` | Text Tool |
| `Del` | Delete selected item |
| `Ctrl + Z` | Undo last action |
| `Ctrl + Y` | Redo action |

## 🎨 UI/UX Highlights
* **Glassmorphism Design**: Background blurs, semi-transparent panels, and smooth neon accents.
* **Animated Authentication**: Flowing geometry background and elegant layout on `/login`.
* **Auto-saving Systems**: Your active board state is persisted locally into the database continuously so data won't be lost.

## Submission Details
This project fulfills all criteria of the Advanced Software Development path — showcasing precise component-level rendering, state syncing over TCP/IP sockets, relational database integration, and CI/CD ready containerized deployments.
