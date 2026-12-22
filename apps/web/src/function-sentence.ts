/**
 * The first sentence of UniProt's function statement, without the citation at
 * its end, which the protein's page gives in full. The page reads it by the
 * same rule.
 */
export function functionSentence(text: string): string {
  const sentence = text.match(/^.*?[.!?](?=\s+[A-Z]|$)/s)?.[0] ?? text;
  return sentence.replace(/ \(PubMed:\d+(?:, PubMed:\d+)*\)\.$/, ".");
}
