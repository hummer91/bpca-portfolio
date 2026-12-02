// PDF 다운로드: 인쇄용 CSS(@media print)를 적용한 뒤 브라우저 인쇄 창에서 PDF 로 저장한다.
document.querySelector('.pdf-export-btn')?.addEventListener('click', () => window.print());
