import { useState, useRef, useEffect } from "react";
import { useListThemes, useDesignChat } from "@workspace/api-client-react";
import type { ChatMessage, ChatResponse } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageSquare, Send, CheckCircle, AlertTriangle, Bot, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface DisplayMessage {
  role: "user" | "assistant";
  content: string;
  response?: ChatResponse;
}

const suggestions = [
  "Make the header background darker and add a subtle gradient",
  "Increase font size for product titles to improve readability",
  "Add more whitespace between sections for a cleaner look",
  "Change the primary button color to match the brand",
];

export default function Chat() {
  const [selectedThemeId, setSelectedThemeId] = useState<string>("");
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: themes, isLoading: themesLoading } = useListThemes();
  const { mutate: chat, isPending: sending } = useDesignChat({
    mutation: {
      onSuccess: (data) => {
        const assistantMsg: DisplayMessage = {
          role: "assistant",
          content: data.message,
          response: data,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setHistory((prev) => [
          ...prev,
          { role: "assistant", content: data.message },
        ]);
      },
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    if (!prompt.trim() || sending) return;
    const userMsg: DisplayMessage = { role: "user", content: prompt.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setHistory((prev) => [...prev, { role: "user", content: prompt.trim() }]);
    chat({
      data: {
        themeId: selectedThemeId || null,
        prompt: prompt.trim(),
        history,
      },
    });
    setPrompt("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)] space-y-4">
      <div className="flex items-start justify-between gap-4 flex-shrink-0">
        <div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight">Design Chat</h1>
          <p className="text-muted-foreground mt-1">Describe changes in plain English — the AI applies them to your theme</p>
        </div>
        <div className="w-48 shrink-0">
          {themesLoading ? <Skeleton className="h-10 w-full" /> : (
            <Select value={selectedThemeId} onValueChange={setSelectedThemeId}>
              <SelectTrigger>
                <SelectValue placeholder="Active theme" />
              </SelectTrigger>
              <SelectContent>
                {themes?.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Message area */}
      <Card className="flex-1 overflow-hidden flex flex-col min-h-0">
        <CardContent className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 py-8">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Bot className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="font-medium text-foreground">Design Agent ready</p>
                <p className="text-sm text-muted-foreground mt-1">Describe what you want to change in your store</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 max-w-lg">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => setPrompt(s)}
                    className="text-left text-xs text-muted-foreground border border-border/50 rounded-lg p-2.5 hover:border-primary/40 hover:text-foreground transition-colors"
                  >
                    "{s}"
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, i) => (
                <div key={i} className={cn("flex gap-3", msg.role === "user" ? "flex-row-reverse" : "flex-row")}>
                  <div className={cn(
                    "w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                    msg.role === "user" ? "bg-muted" : "bg-primary/15"
                  )}>
                    {msg.role === "user"
                      ? <User className="w-3.5 h-3.5 text-muted-foreground" />
                      : <Bot className="w-3.5 h-3.5 text-primary" />}
                  </div>
                  <div className={cn("flex flex-col gap-2 max-w-xl", msg.role === "user" ? "items-end" : "items-start")}>
                    <div className={cn(
                      "rounded-xl px-4 py-2.5 text-sm",
                      msg.role === "user"
                        ? "bg-primary/15 text-foreground rounded-tr-sm"
                        : "bg-card border border-border text-foreground rounded-tl-sm"
                    )}>
                      {msg.content}
                    </div>
                    {msg.response && msg.response.changesApplied.length > 0 && (
                      <div className="space-y-1 w-full">
                        {msg.response.changesApplied.map((c, j) => (
                          <div key={j} className="flex items-center gap-2 text-xs text-muted-foreground">
                            <CheckCircle className="w-3 h-3 text-primary shrink-0" />
                            <span className="font-mono">{c.fileKey}</span>
                            <span>—</span>
                            <span>{c.description}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {msg.response?.requiresManualAction && (
                      <div className="flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg px-3 py-2 text-xs text-yellow-400 max-w-md">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{msg.response.manualInstructions}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex gap-3">
                  <div className="w-7 h-7 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <div className="flex items-center gap-1.5 px-4 py-2.5 bg-card border border-border rounded-xl rounded-tl-sm">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="w-1.5 h-1.5 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
                    ))}
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </CardContent>
      </Card>

      {/* Input area */}
      <div className="flex-shrink-0 flex gap-2">
        <Textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Describe the design change you want… (Enter to send)"
          className="resize-none min-h-[48px] max-h-32 flex-1"
          rows={1}
          disabled={sending}
        />
        <Button
          onClick={handleSend}
          disabled={sending || !prompt.trim()}
          size="icon"
          className="bg-primary text-primary-foreground hover:bg-primary/90 h-12 w-12 shrink-0"
        >
          <Send className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
