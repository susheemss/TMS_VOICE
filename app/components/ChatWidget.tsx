"use client";

import { useRef, useState } from "react";

type ChatMessage = { role: "user" | "assistant"; content: string };

export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "Hi! Ask me about KPIs or alerts." }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastError, setLastError] = useState<string>("");
  const panelRef = useRef<HTMLDivElement | null>(null);

  const downloadErrorScreenshot = async () => {
    if (!panelRef.current || !lastError) {
      return;
    }
    const html2canvas = (await import("html2canvas")).default;
    const canvas = await html2canvas(panelRef.current, {
      backgroundColor: "#ffffff",
      scale: 2
    });
    const link = document.createElement("a");
    link.download = `chat-error-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || loading) {
      return;
    }
    const nextMessages: ChatMessage[] = [
      ...messages,
      { role: "user", content: trimmed }
    ];
    setMessages(nextMessages);
    setLastError("");
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages })
      });
      const rawBody = await response.text();
      let payload: { reply?: string; error?: string } | null = null;
      try {
        payload = JSON.parse(rawBody) as { reply?: string; error?: string };
      } catch {
        payload = null;
      }
      if (!response.ok) {
        const errorMessage =
          payload?.error ??
          `Chat failed (${response.status}). ${rawBody || "The server returned an empty response."}`;
        throw new Error(errorMessage);
      }
      setMessages([
        ...nextMessages,
        { role: "assistant", content: payload?.reply ?? "" }
      ]);
    } catch (error) {
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? error.message
              : "Something went wrong."
        }
      ]);
      setLastError(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-widget">
      {open ? (
        <div className="chat-panel" ref={panelRef}>
          <div className="chat-header">
            <div>
              <div className="chat-title">KPI Assistant</div>
              <div className="chat-subtitle">Ask about trends and alerts</div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {lastError ? (
                <button className="ghost" onClick={downloadErrorScreenshot}>
                  Save Error Shot
                </button>
              ) : null}
              <button className="ghost" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
          </div>
          <div className="chat-body">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`chat-bubble ${message.role}`}
              >
                {message.content}
              </div>
            ))}
          </div>
          <div className="chat-input">
            <input
              value={input}
              placeholder="Ask about OTIF or delay rate..."
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  sendMessage();
                }
              }}
            />
            <button onClick={sendMessage} disabled={loading}>
              {loading ? "..." : "Send"}
            </button>
          </div>
        </div>
      ) : (
        <button className="chat-fab" onClick={() => setOpen(true)}>
          Chat
        </button>
      )}
    </div>
  );
}
