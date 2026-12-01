export interface AiExtractor {
  extract(text: string): Promise<unknown>;
}
