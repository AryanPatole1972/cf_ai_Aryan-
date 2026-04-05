# Wiingy Elite - AI Project Coordinator

**Wiingy Elite** is a state-of-the-art AI agent built on the Cloudflare Workers platform. It serves as an autonomous project coordinator that can break down complex user requests into structured roadmaps, track progress persistently using SQL-backed state, and execute tasks across various integrated tools.

## 🚀 Features

- **Brain**: Powered by **Llama 3.3 70B** (`@cf/meta/llama-3.3-70b-instruct-awq-int4`) via Cloudflare Workers AI.
- **Stateful Memory**: Uses **Durable Objects** with an embedded **SQLite** database to maintain project states across sessions.
- **Coordination Engine**: Implements a multi-step "Project" workflow where the AI proactively plans and ticks off completed tasks.
- **MCP Integration**: Dynamic support for Model Context Protocol (MCP) servers to extend agent capabilities at runtime.
- **Premium UI**: A high-end, responsive React dashboard built with `@cloudflare/kumo`, featuring glassmorphism aesthetics and real-time synchronization.

## 🛠️ Technical Stack

- **Framework**: Cloudflare Workers + Agents SDK
- **Frontend**: React 19 + Vite + Tailwind CSS 4
- **Database**: Durable Objects SQL (SQLite)
- **AI**: Workers AI (Llama 3.3)
- **UI Components**: Cloudflare Kumo

## 🏁 Getting Started

### Prerequisites
1. [Node.js](https://nodejs.org/) installed.
2. A Cloudflare account with a `workers.dev` subdomain configured.

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/cf_ai_wiingy.git
   cd cf_ai_wiingy
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

### Running Locally
1. Log in to Cloudflare:
   ```bash
   npx wrangler login
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
   *Note: Ensure your `workers.dev` subdomain is active in your dashboard.*

### Deployment
Deploy to the global edge:
```bash
npm run deploy
```

## 📂 Project Structure
- `src/server.ts`: The core "Elite" Agent logic, tool definitions, and SQL state management.
- `src/app.tsx`: The high-fidelity React frontend and chat interface.
- `wrangler.jsonc`: Cloudflare configuration including AI bindings and Durable Object migrations.
