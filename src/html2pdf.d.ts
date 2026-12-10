declare module 'html2pdf.js' {
  type Html2PdfChain = {
    set: (options: object) => Html2PdfChain
    from: (source: string | HTMLElement, type?: 'string') => Html2PdfChain
    outputPdf: (type: 'blob') => Promise<Blob>
  }

  export default function html2pdf(): Html2PdfChain
}