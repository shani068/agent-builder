"use client";

import { type AgentTemplate } from "@/lib/templates";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type TemplateCardProps = {
  template: AgentTemplate;
  disabled: boolean;
  creating: boolean;
  onCreate: () => void;
};

export function TemplateCard({ template, disabled, creating, onCreate }: TemplateCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="text-2xl">{template.icon}</span>
          {template.name}
        </CardTitle>
        <CardDescription>{template.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground text-sm">{template.welcomeMessage}</p>
        <ul className="text-muted-foreground mt-2 list-inside list-disc text-xs">
          {template.starterPrompts.slice(0, 2).map((prompt) => (
            <li key={prompt}>{prompt}</li>
          ))}
        </ul>
      </CardContent>
      <CardFooter>
        <Button onClick={onCreate} disabled={disabled}>
          {creating ? "Creating..." : "Use template"}
        </Button>
      </CardFooter>
    </Card>
  );
}
