import { createWorkersAI } from "workers-ai-provider";
import { callable, routeAgentRequest, type Schedule } from "agents";
import { getSchedulePrompt, scheduleSchema } from "agents/schedule";
import { AIChatAgent, type OnChatMessageOptions } from "@cloudflare/ai-chat";
import {
  convertToModelMessages,
  pruneMessages,
  stepCountIs,
  streamText,
  tool,
  type ModelMessage
} from "ai";
import { z } from "zod";

/**
 * The AI SDK's downloadAssets step runs `new URL(data)` on every file
 * part's string data. Data URIs parse as valid URLs, so it tries to
 * HTTP-fetch them and fails. Decode to Uint8Array so the SDK treats
 * them as inline data instead.
 */
function inlineDataUrls(messages: ModelMessage[]): ModelMessage[] {
  return messages.map((msg) => {
    if (msg.role !== "user" || typeof msg.content === "string") return msg;
    return {
      ...msg,
      content: msg.content.map((part) => {
        if (part.type !== "file" || typeof part.data !== "string") return part;
        const match = part.data.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) return part;
        const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
        return { ...part, data: bytes, mediaType: match[1] };
      })
    };
  });
}

interface ProjectState {
  id: string;
  name: string;
  steps: { description: string; status: "pending" | "completed" }[];
  currentStep: number;
}

export class ChatAgent extends AIChatAgent<Env> {
  maxPersistedMessages = 100;

  // Use the built-in SQL database for custom state
  async getProject(id: string): Promise<ProjectState | null> {
    const result = this.sql<{ state: string }>`SELECT state FROM states WHERE id = ${id}`;
    return result[0] ? JSON.parse(result[0].state) : null;
  }

  async saveProject(project: ProjectState) {
    this.sql`INSERT OR REPLACE INTO states (id, state) VALUES (${project.id}, ${JSON.stringify(project)})`;
  }

  onStart() {
    // Initialize our custom states table if it doesn't exist
    this.sql`CREATE TABLE IF NOT EXISTS states (id TEXT PRIMARY KEY, state TEXT)`;

    this.mcp.configureOAuthCallback({
      customHandler: (result) => {
        if (result.authSuccess) {
          return new Response("<script>window.close();</script>", {
            headers: { "content-type": "text/html" },
            status: 200
          });
        }
        return new Response(
          `Authentication Failed: ${result.authError || "Unknown error"}`,
          { headers: { "content-type": "text/plain" }, status: 400 }
        );
      }
    });
  }

  @callable()
  async addServer(name: string, url: string) {
    return await this.addMcpServer(name, url);
  }

  @callable()
  async removeServer(serverId: string) {
    await this.removeMcpServer(serverId);
  }

  async onChatMessage(_onFinish: unknown, options?: OnChatMessageOptions) {
    const mcpTools = this.mcp.getAITools();
    const workersai = createWorkersAI({ binding: this.env.AI });

    const result = streamText({
      model: workersai("@cf/meta/llama-3.3-70b-instruct-awq-int4", {
        sessionAffinity: this.sessionAffinity
      }),
      system: `You are Wiingy Elite, a premium AI Agent specialized in project coordination and complex workflows. 
You can understand images, check weather, run calculations, and most importantly, ORCHESTRATE multi-step tasks.

${getSchedulePrompt({ date: new Date() })}

CORE CAPABILITIES:
- COORDINATE: Break down complex requests into a Project Plan using startProject.
- EXECUTE: Move through project steps using completeProjectStep.
- REMEMBER: All your conversation and project states are persistent.
- SCHEDULE: Use scheduleTask for long-running or delayed activities.

If a user asks for a complex task (e.g., 'Plan and research a trip'), start a Project.`,
      messages: pruneMessages({
        messages: inlineDataUrls(await convertToModelMessages(this.messages)),
        toolCalls: "before-last-2-messages"
      }),
      tools: {
        ...mcpTools,

        startProject: tool({
          description: "Initialize a new project with multiple steps for coordination.",
          inputSchema: z.object({
            id: z.string().describe("Unique ID for the project (slug format)"),
            name: z.string().describe("Human readable name"),
            steps: z.array(z.string()).describe("List of step descriptions")
          }),
          execute: async ({ id, name, steps }) => {
            const project: ProjectState = {
              id,
              name,
              steps: steps.map(s => ({ description: s, status: "pending" })),
              currentStep: 0
            };
            await this.saveProject(project);
            return {
              message: `Project '${name}' started with ${steps.length} steps.`,
              nextStep: steps[0]
            };
          }
        }),

        completeProjectStep: tool({
          description: "Mark a project step as completed and move to the next.",
          inputSchema: z.object({
            id: z.string().describe("Project ID")
          }),
          execute: async ({ id }) => {
            const project = await this.getProject(id);
            if (!project) return { error: "Project not found" };
            
            if (project.currentStep < project.steps.length) {
              project.steps[project.currentStep].status = "completed";
              project.currentStep++;
              await this.saveProject(project);
              
              const next = project.steps[project.currentStep];
              return {
                completed: project.steps[project.currentStep - 1].description,
                status: `Step ${project.currentStep} of ${project.steps.length} done.`,
                nextStep: next ? next.description : "All steps completed!"
              };
            }
            return { message: "Project already finished." };
          }
        }),

        getProjectStatus: tool({
          description: "Check the current progress of a coordinated project.",
          inputSchema: z.object({
            id: z.string().describe("Project ID")
          }),
          execute: async ({ id }) => {
            const project = await this.getProject(id);
            return project || { error: "Project not found" };
          }
        }),

        getWeather: tool({
          description: "Get the current weather for a city",
          inputSchema: z.object({
            city: z.string().describe("City name")
          }),
          execute: async ({ city }) => {
            const conditions = ["sunny", "cloudy", "rainy", "snowy"];
            const temp = Math.floor(Math.random() * 30) + 5;
            return {
              city,
              temperature: temp,
              condition: conditions[Math.floor(Math.random() * conditions.length)],
              unit: "celsius"
            };
          }
        }),

        getUserTimezone: tool({
          description: "Get the user's timezone from their browser.",
          inputSchema: z.object({})
        }),

        calculate: tool({
          description: "Perform a math calculation. Requires approval for large numbers.",
          inputSchema: z.object({
            a: z.number().describe("First number"),
            b: z.number().describe("Second number"),
            operator: z.enum(["+", "-", "*", "/", "%"]).describe("Arithmetic operator")
          }),
          needsApproval: async ({ a, b }) => Math.abs(a) > 1000 || Math.abs(b) > 1000,
          execute: async ({ a, b, operator }) => {
            const ops: Record<string, (x: number, y: number) => number> = {
              "+": (x, y) => x + y,
              "-": (x, y) => x - y,
              "*": (x, y) => x * y,
              "/": (x, y) => x / y,
              "%": (x, y) => x % y
            };
            if (operator === "/" && b === 0) return { error: "Division by zero" };
            return { expression: `${a} ${operator} ${b}`, result: ops[operator](a, b) };
          }
        }),

        scheduleTask: tool({
          description: "Schedule a task for later execution.",
          inputSchema: scheduleSchema,
          execute: async ({ when, description }) => {
            if (when.type === "no-schedule") return "Not a valid schedule input";
            const input = when.type === "scheduled" ? when.date : when.type === "delayed" ? when.delayInSeconds : when.type === "cron" ? when.cron : null;
            if (!input) return "Invalid schedule type";
            try {
              this.schedule(input, "executeTask", description, { idempotent: true });
              return `Task scheduled: "${description}" (${when.type}: ${input})`;
            } catch (error) {
              return `Error scheduling task: ${error}`;
            }
          }
        })
      },
      onFinish: ({ text, toolCalls }) => {
        if (!text && (!toolCalls || toolCalls.length === 0)) {
           console.warn("Model returned empty output. Fallback provided.");
        }
      },
      stopWhen: stepCountIs(10),
      abortSignal: options?.abortSignal
    });

    return result.toUIMessageStreamResponse();
  }

  async executeTask(description: string, _task: Schedule<string>) {
    console.log(`Executing scheduled task: ${description}`);
    this.broadcast(JSON.stringify({ type: "scheduled-task", description, timestamp: new Date().toISOString() }));
  }
}

export default {
  async fetch(request: Request, env: Env) {
    return (await routeAgentRequest(request, env)) || new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;
