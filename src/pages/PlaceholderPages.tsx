import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";

interface SectionPlaceholderProps {
  title: string;
  description: string;
  stepHint: string;
}

export function SectionPlaceholder({ title, description, stepHint }: SectionPlaceholderProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{stepHint}</p>
      </CardContent>
    </Card>
  );
}
