export function selectedMessage<T extends { id: number }>(rows: readonly T[], selectedId?: number): T | undefined {
  return rows.find(message => message.id === selectedId) ?? rows[0];
}

export function formatMessageDate(value: string, language: string, empty: string): string {
  const instant = new Date(value);
  return Number.isFinite(instant.getTime())
    ? instant.toLocaleString(language === "it" ? "it-IT" : "en-GB", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
      })
    : empty;
}
