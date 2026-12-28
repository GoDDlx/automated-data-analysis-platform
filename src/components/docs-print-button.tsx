"use client";

import { Button } from "@/components/ui";

export function DocsPrintButton() {
  return (
    <Button variant="outline" size="sm" icon="doc" onClick={() => window.print()}>
      Print / Save PDF
    </Button>
  );
}
