import { useState, useRef, useCallback } from "react";
import { useListThemes, useCloneDesign } from "@workspace/api-client-react";
import type { CloneResult } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Image as ImageIcon, Upload, CheckCircle, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Clone() {
  const [selectedThemeId, setSelectedThemeId] = useState<string>("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [targetSection, setTargetSection] = useState("");
  const [result, setResult] = useState<CloneResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: themes, isLoading: themesLoading } = useListThemes();
  const { mutate: clone, isPending: cloning } = useCloneDesign({
    mutation: {
      onSuccess: (data) => setResult(data),
    },
  });

  const processFile = (file: File) => {
    if (!file.type.startsWith("image/")) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }, []);

  const handleClone = async () => {
    if (!imagePreview) return;
    const base64 = imagePreview.split(",")[1];
    clone({
      data: {
        themeId: selectedThemeId || null,
        imageBase64: base64,
        targetSection: targetSection || null,
      },
    });
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground tracking-tight">Clone Design</h1>
        <p className="text-muted-foreground mt-1">Upload a screenshot and the AI will replicate that design style in your Shopify theme</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upload panel */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Screenshot to Clone</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Drop zone */}
              <div
                onClick={() => !imagePreview && fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                className={cn(
                  "relative border-2 border-dashed rounded-xl transition-colors",
                  imagePreview ? "border-primary/30 p-2" : "cursor-pointer p-10 flex flex-col items-center justify-center text-center",
                  dragging ? "border-primary bg-primary/5" : !imagePreview ? "border-border hover:border-primary/50 hover:bg-primary/3" : ""
                )}
              >
                {imagePreview ? (
                  <div className="relative">
                    <img src={imagePreview} alt="Preview" className="w-full rounded-lg object-contain max-h-56" />
                    <button
                      onClick={(e) => { e.stopPropagation(); clearImage(); }}
                      className="absolute top-2 right-2 w-7 h-7 bg-background/80 border border-border rounded-full flex items-center justify-center hover:bg-background transition-colors"
                    >
                      <X className="w-3.5 h-3.5 text-foreground" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-xl bg-card border border-border flex items-center justify-center mb-3">
                      <Upload className="w-5 h-5 text-muted-foreground" />
                    </div>
                    <p className="text-sm font-medium text-foreground">Drop screenshot here</p>
                    <p className="text-xs text-muted-foreground mt-1">or click to browse · PNG, JPG, WebP</p>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              {/* Options */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Theme</label>
                  {themesLoading ? (
                    <Skeleton className="h-10 w-full" />
                  ) : (
                    <Select value={selectedThemeId} onValueChange={setSelectedThemeId}>
                      <SelectTrigger>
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
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Target section <span className="text-muted-foreground/50">(optional)</span></label>
                  <Input
                    value={targetSection}
                    onChange={(e) => setTargetSection(e.target.value)}
                    placeholder="e.g. hero, header, product card"
                  />
                </div>
              </div>

              <Button
                className="w-full gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={handleClone}
                disabled={!imagePreview || cloning}
              >
                <Sparkles className="w-4 h-4" />
                {cloning ? "Cloning design…" : "Clone This Design"}
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Results panel */}
        <div className="space-y-4">
          {cloning ? (
            <Card>
              <CardContent className="p-6 space-y-3">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ) : result ? (
            <>
              <Card className="border-primary/30 bg-primary/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-primary" />
                    Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{result.analysis}</p>
                </CardContent>
              </Card>

              {result.changesApplied.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Applied Changes</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {result.changesApplied.map((c, i) => (
                      <div key={i} className="flex items-start gap-3 p-2.5 bg-card/50 rounded-lg border border-border/40">
                        <CheckCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-mono text-primary/80">{c.fileKey}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{c.description}</p>
                        </div>
                        <Badge variant="outline" className={cn("ml-auto shrink-0 text-xs", c.applied ? "border-primary/40 text-primary" : "border-border text-muted-foreground")}>
                          {c.applied ? "Applied" : "Skipped"}
                        </Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {result.cssGenerated && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Generated CSS</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="text-xs font-mono text-muted-foreground bg-background/60 rounded-lg p-3 overflow-x-auto border border-border/40 max-h-48">
                      {result.cssGenerated}
                    </pre>
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <div className="w-14 h-14 rounded-full bg-card border border-border flex items-center justify-center mb-4">
                <ImageIcon className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground text-sm">Upload a screenshot to see the cloned design applied to your theme</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
