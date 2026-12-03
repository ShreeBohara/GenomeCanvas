export function proteinPageTitle(name: string, accession: string, sample: boolean): string {
  return `${name} · ${accession} · ${sample ? "Sample" : "Full"} atlas · GenomeCanvas`;
}
