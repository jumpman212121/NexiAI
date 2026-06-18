import { useState } from "react";
import { useListThemes, useAnalyzeDesign } from "@workspace/api-client-react";
import type { DesignAnalysis } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart2, Sparkles, AlertTriangle, ChevronRight, Star } from "lucide-react";

const priorityColor: Record<string, string> = {
  high: "border-destructive/40 text-destructive",
  medium: "border-yellow-500/40 text-yellow-400",
  low: "border-primary/40 text-primary",
};

export default function Analyze() {
  const [selectedThemeId, setSelectedThemeId] = useState<string>("");
  const [analysis, setAnalysis] = useState<DesignAnalysis | null>(null);

  const { data: themes, isLoading: themesLoading } = useListThemes();
  const { mutate: analyze, isPending: analyzing } = useAnalyzeDesign({
    mutation: {
      onSuccess: (data) => setAnalysis(data),
    },
  });

  const handleAnalyze = () => {
    analyze({ data: { themeId: selectedThemeId || null } });
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Analyze Store</h1>
        <p className="text-muted-foreground mt-1">Get AI-powered design insights and improvement suggestions for your Shopify theme</p>
      </div>

      {/* Controls */}
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex-1 w-full sm:w-auto">
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Select Theme</label>
              {themesLoading ? (
                <Skeleton className="h-10 w-full" />
              ) : (
                <Select value={selectedThemeId} onValueChange={setSelectedThemeId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Auto-detect active theme" />
                  </SelectTrigger>
                  <SelectContent>
                    {themes?.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name}
                        {t.role === "main" && <span className="ml-2 text-xs text-primary">(active)</span>}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="pt-0 sm:pt-5">
              <Button
                onClick={handleAnalyze}
                disabled={analyzing}
                className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Sparkles className="w-4 h-4" />
                {analyzing ? "Analyzing…" : "Analyze Theme"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading state */}
      {analyzing && (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
        </div>
      )}

      {/* Results */}
      {analysis && !analyzing && (
        <div className="space-y-6">
          {/* Score card */}
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-1">Overall Design Score</p>
                  <p className="text-4xl font-bold text-foreground">{analysis.overallScore}<span className="text-lg text-muted-foreground font-normal">/100</span></p>
                  <p className="text-sm text-muted-foreground mt-2 max-w-xl">{analysis.summary}</p>
                </div>
                <div className="w-20 h-20 rounded-full border-4 border-primary/30 flex items-center justify-center shrink-0 shadow-[0_0_30px_rgba(0,255,128,0.15)]">
                  <Star className="w-8 h-8 text-primary" />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Suggestions */}
          <div>
            <h2 className="text-lg font-semibold text-foreground mb-3 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-muted-foreground" />
              Improvement Suggestions ({analysis.suggestions.length})
            </h2>
            <div className="space-y-3">
              {analysis.suggestions.map((s, i) => (
                <Card key={i} className="hover:border-border/80 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge variant="outline" className={`text-xs ${priorityColor[s.priority] ?? ""}`}>
                            {s.priority}
                          </Badge>
                          <Badge variant="outline" className="text-xs text-muted-foreground border-border/40">
                            {s.category}
                          </Badge>
                        </div>
                        <p className="font-medium text-foreground text-sm">{s.title}</p>
                        <p className="text-sm text-muted-foreground mt-1">{s.description}</p>
                        {s.suggestedChange && (
                          <div className="mt-2 bg-card rounded-md p-2 border border-border/40">
                            <p className="text-xs text-muted-foreground font-mono">{s.suggestedChange}</p>
                          </div>
                        )}
                        {s.fileKey && (
                          <p className="text-xs text-primary/70 mt-1 font-mono">→ {s.fileKey}</p>
                        )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Empty state */}
      {!analysis && !analyzing && (
        <div className="text-center py-16">
          <div className="w-16 h-16 rounded-full bg-card border border-border flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-7 h-7 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground text-sm">Select a theme and click <strong className="text-foreground">Analyze Theme</strong> to get AI suggestions.</p>
        </div>
      )}
    </div>
  );
}
