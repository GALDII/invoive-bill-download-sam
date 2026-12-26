import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { convertAmountToWords } from './format';
import { calculateTotals, getBalance } from './invoice';

/** Builds the PDF used for the preview, the download and printing, so all three always match. */
export const buildPDF = (invoice, profile = {}) => {
    const { invoiceDetails, sellerDetails, buyerDetails, items } = invoice;
    const totals = calculateTotals(items, sellerDetails, buyerDetails);
    const margin = profile.pdfMargin || 14;
    const fontSize = profile.pdfFontSize || 9;

    const doc = new jsPDF('p', 'mm', 'a4');

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const center = pageWidth / 2;

    // Company Information (Seller) - Starting at top
    let currentY = 13;
    
    if (profile.logo && profile.showLogo) {
        try {
            const { width, height } = doc.getImageProperties(profile.logo);
            const scale = Math.min(30 / width, 15 / height);
            doc.addImage(profile.logo, margin, 8, width * scale, height * scale);
        } catch (error) {
            console.error('The logo could not be added to the PDF', error);
        }
    }

    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(sellerDetails.name, center, currentY, { align: 'center' });

    currentY += 5;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const sellerAddress = doc.splitTextToSize(sellerDetails.address, pageWidth - 80);
    doc.text(sellerAddress, center, currentY, { align: 'center' });
    currentY += (sellerAddress.length - 1) * 4;

    currentY += 5;
    const gstinText = `GSTIN : ${sellerDetails.gstin}`;
    const gstinTextWidth = doc.getTextWidth(gstinText);
    const stateCodeText = `State Code : ${sellerDetails.stateCode}`;
    const stateCodeTextWidth = doc.getTextWidth(stateCodeText);
    const totalWidth = gstinTextWidth + stateCodeTextWidth + 10;
    const gstinX = center - (totalWidth / 2);

    doc.text(gstinText, gstinX, currentY);

    const stateCodeX = gstinX + gstinTextWidth + 5;
    doc.text(stateCodeText, stateCodeX, currentY);

    currentY += 4;
    doc.setLineWidth(0.5);
    doc.line(margin, currentY, pageWidth - margin, currentY);

    // Main Title ("TAX INVOICE")
    currentY += 3;
    doc.setFillColor(232, 241, 252);
    doc.rect(margin, currentY, pageWidth - (margin * 2), 10, 'F');

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(0, 0, 0);
    doc.text('TAX INVOICE', center, currentY + 6.5, { align: 'center' });

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('Original For Recipient', pageWidth - margin - 2, currentY + 6.5, { align: 'right' });

    currentY += 17;

    // Invoice & Billing Details
    doc.setFontSize(9);
    const col1 = margin;
    const col2 = pageWidth / 2 + 5;
    const keyX = col2;
    const valueX = col2 + 35;

    // Left Column (Receiver / Billed To)
    doc.setFont('helvetica', 'bold');
    doc.text('Details of Receiver | Billed to', col1, currentY);
    doc.setFont('helvetica', 'normal');
    doc.text(buyerDetails.name, col1, currentY + 5);
    const buyerAddress = doc.splitTextToSize(buyerDetails.address, (pageWidth / 2) - 30);
    doc.text(buyerAddress, col1, currentY + 10);
    let leftY = currentY + 10 + (buyerAddress.length * 4);
    doc.text(`GSTIN: ${buyerDetails.gstin}`, col1, leftY + 5);
    doc.text(`State: ${buyerDetails.state}`, col1, leftY + 10);
    doc.text(`State Code : ${buyerDetails.stateCode}`, col1, leftY + 15);

    // Top Right (Invoice Info)
    doc.setFont('helvetica', 'bold');
    doc.text('Invoice Number', keyX, currentY);
    doc.setFont('helvetica', 'normal');
    doc.text(invoiceDetails.number, valueX, currentY);

    doc.setFont('helvetica', 'bold');
    doc.text('Invoice Date', keyX, currentY + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(invoiceDetails.date, valueX, currentY + 5);

    doc.setFont('helvetica', 'bold');
    doc.text('State', keyX, currentY + 10);
    doc.setFont('helvetica', 'normal');
    doc.text(sellerDetails.state, valueX, currentY + 10);

    doc.setFont('helvetica', 'bold');
    doc.text('Reverse Charge', keyX, currentY + 15);
    doc.setFont('helvetica', 'normal');
    doc.text(invoiceDetails.reverseCharge, valueX, currentY + 15);

    if (invoiceDetails.dueDate) {
        doc.setFont('helvetica', 'bold');
        doc.text('Due Date', keyX, currentY + 20);
        doc.setFont('helvetica', 'normal');
        doc.text(invoiceDetails.dueDate, valueX, currentY + 20);
    }

    // Right Column (Consignee / Shipped To)
    let y2 = currentY + 28;
    doc.setFont('helvetica', 'bold');
    doc.text('Details of Consignee | Shipped to', keyX, y2);
    doc.setFont('helvetica', 'normal');
    doc.text(buyerDetails.name, keyX, y2 + 5);
    const consigneeAddress = doc.splitTextToSize(buyerDetails.address, (pageWidth / 2) - 30);
    doc.text(consigneeAddress, keyX, y2 + 10);
    let rightY = y2 + 10 + (consigneeAddress.length * 4);
    doc.text(`GSTIN: ${buyerDetails.gstin}`, keyX, rightY + 5);
    doc.text(`State: ${buyerDetails.state}`, keyX, rightY + 10);
    doc.text(`State Code : ${buyerDetails.stateCode}`, keyX, rightY + 15);

    // Product Details Table
    // Sales to another state carry a single IGST; sales within the state split into CGST + SGST
    const taxes = totals.isInterState
        ? [{ name: 'IGST', share: 1, total: totals.totalIgst }]
        : [
            { name: 'CGST', share: 0.5, total: totals.totalCgst },
            { name: 'SGST', share: 0.5, total: totals.totalSgst },
        ];
    const tableStartY = Math.max(leftY, rightY) + 20;
    const tableHead = [
        [
            { content: 'Sr. No.', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'Name of Product', rowSpan: 2, styles: { valign: 'middle' } },
            { content: 'HSN/SAC', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'QTY', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
            { content: 'Rate', rowSpan: 2, styles: { halign: 'right', valign: 'middle' } },
            { content: 'Taxable Value', rowSpan: 2, styles: { halign: 'right', valign: 'middle' } },
            ...taxes.map(tax => ({ content: tax.name, colSpan: 2, styles: { halign: 'center' } })),
            { content: 'Total', rowSpan: 2, styles: { halign: 'right', valign: 'middle' } },
        ],
        taxes.flatMap(() => [
            { content: 'Rate', styles: { halign: 'right' } },
            { content: 'Amount', styles: { halign: 'right' } },
        ])
    ];

    const tableBody = [];
    items.forEach((item, index) => {
        const taxableValue = (parseFloat(item.quantity) || 0) * (parseFloat(item.rate) || 0);
        const gstRate = parseFloat(item.gstRate) || 0;
        const itemTotal = taxableValue + (taxableValue * gstRate) / 100;

        tableBody.push([
            index + 1, item.description, item.hsn, item.quantity,
            `Rs. ${Number(item.rate).toFixed(2)}`, `Rs. ${taxableValue.toFixed(2)}`,
            ...taxes.flatMap(tax => [
                `${(gstRate * tax.share).toFixed(2)}%`,
                `Rs. ${((taxableValue * gstRate * tax.share) / 100).toFixed(2)}`,
            ]),
            `Rs. ${itemTotal.toFixed(2)}`,
        ]);
    });

    const totalQty = items.reduce((sum, item) => sum + (parseFloat(item.quantity) || 0), 0);

    tableBody.push([
        { content: 'Total', colSpan: 3, styles: { halign: 'right', fontStyle: 'bold' } },
        { content: totalQty, styles: { fontStyle: 'bold', halign: 'center' } },
        { content: '', styles: { fontStyle: 'bold', halign: 'right' } },
        { content: `Rs. ${totals.subtotal.toFixed(2)}`, styles: { fontStyle: 'bold', halign: 'right' } },
        ...taxes.flatMap(tax => [
            '',
            { content: `Rs. ${tax.total.toFixed(2)}`, styles: { fontStyle: 'bold', halign: 'right' } },
        ]),
        { content: `Rs. ${totals.grandTotal.toFixed(2)}`, styles: { fontStyle: 'bold', halign: 'right' } }
    ]);

    autoTable(doc, {
        head: tableHead,
        body: tableBody,
        startY: tableStartY,
        theme: 'grid',
        headStyles: {
            fillColor: [232, 241, 252],
            textColor: 0,
            fontSize: 8,
            lineWidth: 0.1,
            lineColor: [150, 150, 150]
        },
        styles: {
            fontSize: fontSize - 1,
            lineWidth: 0.1,
            lineColor: [150, 150, 150],
            cellPadding: 1.5
        },
        columnStyles: {
            0: { halign: 'center', cellWidth: 10 },
            1: { cellWidth: 35 },
            2: { halign: 'center' },
            3: { halign: 'center', cellWidth: 10 },
            4: { halign: 'right' },
            5: { halign: 'right' },
            6: { halign: 'right', cellWidth: totals.isInterState ? 15 : 12 },
            7: { halign: 'right' },
            8: totals.isInterState ? { halign: 'right' } : { halign: 'right', cellWidth: 12 },
            9: { halign: 'right' },
            10: { halign: 'right' },
        },
        didDrawCell: (data) => {
            if (data.row.index === tableBody.length - 1) {
                data.cell.styles.fillColor = '#f8f9fa';
                data.cell.styles.lineWidth = 0.1;
            }
        }
    });

    // Final Amounts & Footer Section
    let finalY = doc.lastAutoTable.finalY;
    let footerStartY = finalY + 5;
    if (footerStartY + 55 > pageHeight - 10) {
        doc.addPage();
        footerStartY = margin;
    }

    const leftColWidth = (pageWidth - (margin * 2)) / 2;
    const rightColWidth = (pageWidth - (margin * 2)) / 2;

    // Convert grand total to words
    const amountInWords = convertAmountToWords(totals.roundedGrandTotal);

    // Draw container and left side manually
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.1);

    const containerHeight = 55;

    // Draw the main container
    doc.rect(margin, footerStartY, pageWidth - (margin * 2), containerHeight);
    doc.line(center, footerStartY, center, footerStartY + containerHeight);

    // LEFT SIDE - Amount in words with manual text rendering
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Total Invoice Amount in words', margin + 2, footerStartY + 5);

    doc.setFont('helvetica', 'normal');
    const wrappedAmount = doc.splitTextToSize(amountInWords, leftColWidth - 4);
    doc.text(wrappedAmount, margin + 2, footerStartY + 11);

    // RIGHT SIDE - Summary Table
    const summaryStartY = footerStartY + 1;
    autoTable(doc, {
        body: [
            ['Total Amount Before Tax', `Rs. ${totals.subtotal.toFixed(2)}`],
            ...taxes.map(tax => [`Add : ${tax.name}`, `Rs. ${tax.total.toFixed(2)}`]),
            [
                { content: 'Total Tax Amount', styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } },
                { content: `Rs. ${totals.totalTax.toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } }
            ],
            ['Round Off', `Rs. ${totals.roundOffAmount >= 0 ? '+' : ''}${totals.roundOffAmount.toFixed(2)}`],
            [
                { content: 'Final Invoice Amount', styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } },
                { content: `Rs. ${totals.roundedGrandTotal.toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [248, 249, 250] } }
            ],
            ['Balance Due', `Rs. ${getBalance({ ...invoice, totals }).toFixed(2)}`]
        ],
        startY: summaryStartY,
        margin: { left: center + 2, right: margin + 1 },
        tableWidth: rightColWidth - 3,
        theme: 'grid',
        styles: {
            fontSize: 9,
            cellPadding: 2,
            lineWidth: 0.1,
            lineColor: [150, 150, 150]
        },
        columnStyles: {
            0: { halign: 'left', cellWidth: (rightColWidth - 3) * 0.6 },
            1: { halign: 'right', cellWidth: (rightColWidth - 3) * 0.4 }
        }
    });

    // Terms & Signature
    let bottomY = footerStartY + containerHeight + 15;

    doc.setFontSize(8);
    const terms = invoice.terms ? doc.splitTextToSize(invoice.terms, pageWidth / 2 - margin - 5) : [];
    if (bottomY + Math.max(20, 4 + terms.length * 4) > pageHeight - 10) {
        doc.addPage();
        bottomY = margin;
    }

    doc.setFontSize(8);
    if (terms.length) {
        doc.setFont('helvetica', 'bold');
        doc.text('Terms And Conditions', margin, bottomY);
        doc.setFont('helvetica', 'normal');
        terms.forEach((line, i) => doc.text(line, margin, bottomY + 4 + i * 4));
    }

    doc.setFont('helvetica', 'normal');
    doc.text('Certified that the particular given above are true and correct for,', pageWidth - margin, bottomY, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(`For, ${sellerDetails.name}`, pageWidth - margin, bottomY + 6, { align: 'right' });
    doc.text('Authorised Signatory', pageWidth - margin, bottomY + 20, { align: 'right' });

    for (let page = 1; page <= doc.getNumberOfPages(); page++) {
        doc.setPage(page);
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.5);
        doc.rect(5, 5, pageWidth - 10, pageHeight - 10);
    }

    return doc;
};

export const downloadPDF = (invoice, profile) =>
    buildPDF(invoice, profile).save(`Invoice-${invoice.invoiceDetails.number}.pdf`);

/** Prints from a window the caller opened during the click, so pop-up blockers allow it. */
export const printPDF = (invoice, profile, printWindow) => {
    const doc = buildPDF(invoice, profile);
    doc.autoPrint();
    printWindow.location.href = URL.createObjectURL(doc.output('blob'));
};
