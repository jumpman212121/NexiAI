import { useGetShopifyStatus, useGetChatHistory, useListThemes } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart2, MessageSquare, Image as ImageIcon, Store, ArrowRight, Clock, CheckCircle, AlertCircle } from "lucide-react";
import { useLocation } from "wouter";

export default function Home() {
  const [, navigate] = useLocation();
  const { data: status, isLoading: statusLoading } = useGetShopifyStatus();
  const { data: history, isLoading: historyLoading } = useGetChatHistory();
  const { data: themes } = useListThemes();

  const features = [
    {
      icon: BarChart2,
      title: "Analyze Store",
      description: "AI-powered analysis of your current Shopify theme with actionable improvement suggestions.",
      href: "/analyze",
      color: "text-blue-400",
    },
    {
      icon: MessageSquare,
      title: "Design Chat",
      description: "Describe changes in plain English and have them applied to your theme automatically.",
      href: "/chat",
      color: "text-primary",
    },
    {
      icon: ImageIcon,
      title: "Clone Design",
      description: "Upload a screenshot of any design and replicate its style into your Shopify theme.",
      href: "/clone",
      color: "text-purple-400",
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-1">AI-powered design management for your Shopify store</p>
      </div>

      {/* Store Status Banner */}
      {statusLoading ? (
        <Skeleton className="h-20 w-full rounded-xl" />
      ) : status?.connected ? (
        <Card className="border-primary/30 bg-primary/5 shadow-[0_0_20px_rgba(0,255,128,0.05)]">
          <CardContent className="flex items-center justify-between p-5">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center">
                <Store className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-foreground">{status.shopName || status.shop}</p>
                  <div className="w-1.5 h-1.5 rounded-full bg-primary shadow-[0_0_6px_rgba(0,255,128,0.9)]" />
                  <span className="text-xs text-primary font-medium">Connected</span>
                </div>
                <p className="text-sm text-muted-foreground">{themes?.length ?? 0} theme{themes?.length !== 1 ? "s" : ""} available</p>
              </div>
            </div>
            <Badge variant="outline" className="border-primary/40 text-primary text-xs">Active</Badge>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex items-center justify-between p-5">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-destructive/15 flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <p className="font-semibold text-foreground">No store connected</p>
                <p className="text-sm text-muted-foreground">Connect your Shopify store to get started</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => window.location.href = status?.authUrl || "/api/auth?shop="}
            >
              Connect Now
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Feature Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {features.map((f) => {
          const Icon = f.icon;
          return (
            <Card
              key={f.href}
              className="group cursor-pointer hover:border-primary/40 transition-all duration-200 hover:shadow-[0_0_20px_rgba(0,255,128,0.08)]"
              onClick={() => navigate(f.href)}
            >
              <CardHeader className="pb-2">
                <div className={`w-9 h-9 rounded-md bg-card border border-border flex items-center justify-center mb-2 group-hover:border-primary/30 transition-colors`}>
                  <Icon className={`w-4 h-4 ${f.color}`} />
                </div>
                <CardTitle className="text-base">{f.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{f.description}</p>
                <div className="flex items-center gap-1 mt-4 text-xs text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  Open <ArrowRight className="w-3 h-3" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4 text-muted-foreground" />
            Recent Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          {historyLoading ? (
            <div className="space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : !history || history.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No design changes yet. Start by analyzing your store or chatting with the design agent.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {history.slice(0, 5).map((item) => (
                <div key={item.id} className="flex items-start justify-between p-3 rounded-lg bg-card/50 border border-border/50">
                  <div className="flex items-start gap-3 min-w-0">
                    <CheckCircle className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{item.prompt}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {item.changesApplied} change{item.changesApplied !== 1 ? "s" : ""} applied · {item.type}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground shrink-0 ml-4">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
