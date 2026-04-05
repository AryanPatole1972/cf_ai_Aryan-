# AI Prompts Used for **Wiingy Elite**

Below are the primary architectural prompts used to build the Wiingy Elite platform. This project was developed as a collaborative effort between the developer and an AI coding assistant.

## 1. System Core Architecture
**Prompt:**
> "Build me a premium, stateful AI agent on Cloudflare using the Agents SDK and Llama 3.3. I want it to handle complex project coordination. Implement a Durable Object named 'ChatAgent' that uses SQL for state management of multi-step projects. Include tools like 'startProject', 'completeProjectStep', and 'getProjectStatus'. Use @cf/meta/llama-3.3-70b-instruct-awq-int4 as the brain."

## 2. Advanced UI & Aesthetics
**Prompt:**
> "Create a high-fidelity React frontend for the Wiingy Elite agent using @cloudflare/kumo. The design should be 'Elite': use dark-mode tokens, glassmorphism, and a high-end coordination dashboard. Show real-time connection status with a heartbeat-like animation. Ensure the UI is fully type-safe and avoids common Kumo prop mismatches (no 'icon' on Button, etc)."

## 3. Tool Coordination & Fail-Safe
**Prompt:**
> "Refactor the tool invocation in the agent to include an 'onFinish' fallback. If the model output is empty (refusal or error), provide a graceful reasoning part to the user. Ensure 'addToolOutput' is used correctly in the frontend to handle server-side 'needsApproval' flows. Optimize the message pruning logic for a larger context window on Llama 3.3."

## 4. MCP Integration
**Prompt:**
> "Add a dynamic MCP (Model Context Protocol) management portal to the header. Users should be able to register and unregister remote MCP nodes at runtime. Ensure the tool counts are updated in the UI badge instantly upon synchronization."
