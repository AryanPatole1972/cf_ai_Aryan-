import React, { Suspense, useCallback, useState, useEffect, useRef } from "react";
import { useAgent } from "agents/react";
import { useAgentChat } from "@cloudflare/ai-chat/react";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import type { MCPServersState } from "agents";
import type { ChatAgent } from "./server";
import {
  Badge,
  Button,
  Empty,
  InputArea,
  Surface,
  Switch,
  Text
} from "@cloudflare/kumo";
import { Toasty, useKumoToastManager } from "@cloudflare/kumo/components/toast";
import { Streamdown } from "streamdown";
import { code } from "@streamdown/code";
import {
  PaperPlaneRightIcon,
  StopIcon,
  TrashIcon,
  GearIcon,
  CircleIcon,
  MoonIcon,
  SunIcon,
  CheckCircleIcon,
  XCircleIcon,
  BrainIcon,
  LightningIcon,
  PlugsConnectedIcon,
  PlusIcon,
  XIcon,
  PaperclipIcon,
  ImageIcon
} from "@phosphor-icons/react";

// ── Types ──
interface Attachment {
  id: string;
  file: File;
  preview: string;
  mediaType: string;
}

// ── Attachment Helpers ──
function createAttachment(file: File): Attachment {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    preview: URL.createObjectURL(file),
    mediaType: file.type || "application/octet-stream"
  };
}

function fileToDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── Theme Toggle ──
function ThemeToggle() {
  const [dark, setDark] = useState(
    () => document.documentElement.getAttribute("data-mode") === "dark"
  );
  const toggle = useCallback(() => {
    const next = !dark;
    setDark(next);
    const mode = next ? "dark" : "light";
    document.documentElement.setAttribute("data-mode", mode);
    localStorage.setItem("theme", mode);
  }, [dark]);

  return (
    <Button variant="secondary" onClick={toggle} aria-label="Toggle theme">
      {dark ? <SunIcon size={18} weight="duotone" className="text-yellow-400" /> : <MoonIcon size={18} weight="duotone" className="text-indigo-400" />}
    </Button>
  );
}

// ── Tool Rendering ──
function ToolPartView({ part, addToolOutput }: { part: any; addToolOutput: any; }) {
  if (!isToolUIPart(part)) return null;
  const toolName = getToolName(part);

  if (part.state === "output-available") {
    return (
      <div className="flex justify-start w-full">
        <Surface className="max-w-[90%] px-5 py-4 rounded-[1.5rem] bg-kumo-base ring-1 ring-white/10 shadow-xl text-left">
          <div className="flex items-center gap-3 mb-2">
            <GearIcon size={16} className="text-blue-400" weight="duotone" />
            <span className="text-sm font-black tracking-tight">{toolName}</span>
            <Badge variant="primary" className="bg-green-500/20 text-green-400 border-none px-2 rounded text-[10px]">Success</Badge>
          </div>
          <div className="font-mono text-[11px] opacity-60 bg-black/20 p-3 rounded-xl overflow-x-auto">
            {JSON.stringify(part.output, null, 2)}
          </div>
        </Surface>
      </div>
    );
  }

  if ("approval" in part && (part as any).state === "approval-requested") {
    return (
      <div className="flex justify-start w-full">
        <Surface className="max-w-[90%] px-5 py-4 rounded-[1.5rem] bg-indigo-500/5 ring-1 ring-indigo-500/30 text-left">
          <div className="flex items-center gap-3 mb-3">
            <LightningIcon size={16} className="text-indigo-400" weight="fill" />
            <span className="text-sm font-black tracking-tight tracking-widest uppercase text-[10px]">Verify Directive: {toolName}</span>
          </div>
          <div className="flex gap-3">
            <Button variant="primary" className="flex-1 bg-indigo-600 hover:bg-indigo-500 border-none" onClick={() => addToolOutput({ toolCallId: part.toolCallId, state: "output-available", output: { approved: true } })}>
              <CheckCircleIcon size={16} className="mr-2" /> Allow Execute
            </Button>
            <Button variant="secondary" onClick={() => addToolOutput({ toolCallId: part.toolCallId, state: "output-error", errorText: "User denied approval" })}>
              <XCircleIcon size={16} className="text-red-400" />
            </Button>
          </div>
        </Surface>
      </div>
    );
  }

  return null;
}

// ── Main Controller ──
function Chat() {
  const [connected, setConnected] = useState(false);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toasts = useKumoToastManager();
  const [mcpState, setMcpState] = useState<MCPServersState>({ prompts: [], resources: [], servers: {}, tools: [] });
  const [showMcpPanel, setShowMcpPanel] = useState(false);

  const agent = useAgent<ChatAgent>({
    agent: "ChatAgent",
    onOpen: () => setConnected(true),
    onClose: () => setConnected(false),
    onMcpUpdate: (state) => setMcpState(state)
  });

  const { messages, sendMessage, clearHistory, addToolOutput, stop, status } = useAgentChat({ agent });
  const isStreaming = status === "streaming" || status === "submitted";
  const mcpToolCount = mcpState.tools.length;

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  const addFiles = useCallback((files: FileList | File[]) => {
    const images = Array.from(files).filter((f) => f.type.startsWith("image/"));
    setAttachments((prev) => [...prev, ...images.map(createAttachment)]);
  }, []);

  const send = useCallback(async () => {
    const text = input.trim();
    if ((!text && attachments.length === 0) || isStreaming) return;
    setInput("");
    const parts: any[] = text ? [{ type: "text", text }] : [];
    for (const att of attachments) {
      parts.push({ type: "file", mediaType: att.mediaType, url: await fileToDataUri(att.file) });
      URL.revokeObjectURL(att.preview);
    }
    setAttachments([]);
    sendMessage({ role: "user", parts });
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  }, [input, attachments, isStreaming, sendMessage]);

  return (
    <div className="flex flex-col h-screen bg-kumo-elevated relative text-left overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files); }}>

      {isDragging && <div className="absolute inset-0 z-[100] flex items-center justify-center bg-indigo-600/10 backdrop-blur-xl border-4 border-dashed border-indigo-500 m-6 rounded-[3rem] pointer-events-none" />}

      {/* Glass Header */}
      <header className="px-8 py-5 bg-kumo-base/90 backdrop-blur-3xl border-b border-kumo-line/50 shadow-2xl z-50 sticky top-0">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-5">
            <div className="p-3 bg-indigo-600 rounded-2xl shadow-xl shadow-indigo-600/20">
              <BrainIcon size={26} weight="fill" className="text-white" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-2xl font-black italic uppercase text-indigo-500">Wiingy Elite</h1>
              <span className="text-[10px] font-black tracking-widest opacity-60">Coordination Platform 🦾</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 bg-black/10 rounded-full">
              <div className={`w-2 h-2 rounded-full ${connected ? "bg-green-500 animate-pulse" : "bg-red-500"}`} />
              <span className="text-[10px] font-black uppercase opacity-60">{connected ? "Synched" : "Offline"}</span>
            </div>
            <ThemeToggle />
            <Button variant="secondary" onClick={() => setShowMcpPanel(!showMcpPanel)}>
              <PlugsConnectedIcon size={20} className="mr-1.5" /> MCP {mcpToolCount > 0 && <Badge variant="primary">{mcpToolCount}</Badge>}
            </Button>
            <Button variant="secondary" onClick={clearHistory} className="p-2">
              <TrashIcon size={20} className="text-red-400" />
            </Button>
          </div>
        </div>
      </header>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto px-8 py-10">
        <div className="max-w-4xl mx-auto space-y-12">
          {messages.length === 0 && (
            <div className="py-24 text-center animate-fade-in">
              <Surface className="p-16 rounded-[4rem] bg-kumo-base shadow-4xl flex flex-col items-center gap-8 ring-1 ring-white/5">
                <div className="w-24 h-24 bg-indigo-600 rounded-[2.5rem] flex items-center justify-center shadow-indigo-500/40 shadow-2xl">
                  <BrainIcon size={48} className="text-white" weight="fill" />
                </div>
                <h2 className="text-4xl font-black uppercase italic accent-text">System Handshake established</h2>
                <div className="grid grid-cols-2 gap-4 w-full max-w-md mx-auto">
                  {["Start Roadmap", "Analyze State", "Audit Nodes", "Elite Support"].map(t => (
                    <Button key={t} variant="secondary" className="py-6 rounded-3xl font-black text-[11px] uppercase" onClick={() => sendMessage({ role: "user", parts: [{ type: "text", text: t }] })}>{t}</Button>
                  ))}
                </div>
              </Surface>
            </div>
          )}

          {messages.map((m, idx) => {
            const isUser = m.role === "user";
            return (
              <div key={m.id} className={`flex flex-col gap-4 ${isUser ? "items-end" : "items-start"}`}>
                {m.parts.filter(isToolUIPart).map(part => <ToolPartView key={part.toolCallId} part={part} addToolOutput={addToolOutput} />)}

                {m.parts.filter(p => p.type === "reasoning" && (p as any).text?.trim()).map((p, i) => (
                  <details key={i} className="max-w-[90%] w-full" open={(p as any).state !== "done"}>
                    <summary className="p-4 rounded-3xl bg-indigo-500/5 border border-indigo-500/10 cursor-pointer list-none text-[11px] font-black uppercase flex gap-3 items-center">
                      <BrainIcon size={18} className="text-indigo-400" /> Intelligence Trace
                    </summary>
                    <div className="mt-4 p-6 bg-black/20 rounded-[2rem] text-xs font-mono opacity-50">{(p as any).text}</div>
                  </details>
                ))}

                {m.parts.filter(p => p.type === "text").map((p, i) => (
                  <div key={i} className={`max-w-[85%] px-7 py-5 rounded-[2.5rem] ${isUser ? "bg-indigo-600 text-white rounded-tr-sm" : "bg-kumo-base border border-kumo-line rounded-tl-sm shadow-xl"}`}>
                    <Streamdown className="sd-theme leading-relaxed text-[15px]" plugins={{ code }} controls={false}>
                      {(p as any).text}
                    </Streamdown>
                  </div>
                ))}
              </div>
            );
          })}
          <div ref={messagesEndRef} className="h-10" />
        </div>
      </div>

      {/* Input */}
      <footer className="p-8 bg-gradient-to-t from-kumo-base to-transparent relative">
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="max-w-4xl mx-auto">
          <div className="relative flex items-end gap-4 p-4 rounded-[3.5rem] bg-kumo-base shadow-4xl ring-1 ring-white/10 focus-within:ring-indigo-500/50 transition-all group">
            <Button type="button" variant="secondary" className="p-3.5 rounded-[2rem]" onClick={() => fileInputRef.current?.click()} disabled={isStreaming}>
              <PaperclipIcon size={24} />
            </Button>
            <InputArea ref={textareaRef} value={input} onValueChange={setInput} placeholder="Directive required..." disabled={isStreaming} className="flex-1 py-3 text-sm" onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <Button type="submit" variant="primary" className="p-4 rounded-[2rem] bg-indigo-600 shadow-xl shadow-indigo-600/30" disabled={(!input.trim() && attachments.length === 0) || !connected}>
              {isStreaming ? <StopIcon size={24} className="animate-spin" /> : <PaperPlaneRightIcon size={24} weight="fill" />}
            </Button>
          </div>
        </form>
      </footer>
    </div>
  );
}

export default function App() { return (<Toasty><Suspense fallback={<div className="h-screen bg-kumo-elevated flex items-center justify-center text-indigo-500 animate-pulse">INIT_ELITE...</div>}><Chat /></Suspense></Toasty>); }
