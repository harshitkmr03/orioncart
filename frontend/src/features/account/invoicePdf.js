import { getRealOrderStatus, formatStatusLabel } from '../../utils/orderUtils';

const DISPUTE_WINDOW_MS = 24 * 60 * 60 * 1000;

export const getDisputeDeadline = (order) => {
    const candidates = [
        order.updatedAt,
        order.scheduleTime,
        order.scheduledSlot,
        order.createdAt,
    ].filter(Boolean);

    for (const ts of candidates) {
        const t = new Date(ts);
        if (!Number.isNaN(t.getTime())) {
            return new Date(t.getTime() + DISPUTE_WINDOW_MS);
        }
    }
    return new Date(Date.now() + DISPUTE_WINDOW_MS);
};

export const formatCurrency = (value) => `₹${Number(value || 0).toFixed(2)}`;

const formatPdfMoney = (value) => `Rs. ${Number(value || 0).toFixed(2)}`;

export const formatDateTime = (value) => {
    if (!value) return 'Recently';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? 'Recently' : parsed.toLocaleString();
};

export const downloadInvoice = async (order, userName) => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210;
    const margin = 16;
    const contentW = W - margin * 2;
    const invoiceNumber = `INV-ORION-${String(order.id || 0).padStart(5, '0')}`;
    const orderStatus = formatStatusLabel(getRealOrderStatus(order));
    const paymentStatus = formatStatusLabel(order.paymentStatus || 'PAID');
    const paymentMethod = (order.paymentMethod || 'ONLINE').toUpperCase();

    // Header banner (Slate 900 + Indigo 600 accent stripe)
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, W, 32, 'F');
    doc.setFillColor(79, 70, 229);
    doc.rect(0, 32, W, 2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text('OrionCart', margin, 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text('Hyperlocal Marketplace  •  Shop Smarter, Delivered Faster', margin, 21);

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('TAX INVOICE', W - margin, 13, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(`${invoiceNumber}  |  Order #${order.id}`, W - margin, 19.5, { align: 'right' });
    doc.text(`Issued: ${formatDateTime(order.createdAt)}`, W - margin, 25, { align: 'right' });

    // Metadata 3-column summary card with dynamic height
    const cardTop = 40;
    const colW = (contentW - 8) / 3;
    const col1X = margin + 4;
    const col2X = margin + 4 + colW + 2;
    const col3X = margin + 4 + (colW + 2) * 2;

    const addressLines = doc.splitTextToSize(
        order.deliveryAddress || 'Local Store Pickup',
        colW - 4
    );
    const metaHeight = Math.max(30, 18 + addressLines.length * 4.2);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, cardTop, contentW, metaHeight, 2.5, 2.5, 'FD');

    let rowY = cardTop + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('BILLED TO', col1X, rowY);
    doc.text('STORE & FULFILLMENT', col2X, rowY);
    doc.text('PAYMENT & TRACKING', col3X, rowY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(userName || order.contactName || 'Customer', col1X, rowY + 5);
    doc.text(doc.splitTextToSize(order.shopName || 'OrionCart Partner Store', colW - 4)[0], col2X, rowY + 5);
    doc.text(`${paymentMethod}  •  ${paymentStatus}`, col3X, rowY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    let addrY = rowY + 10;
    if (order.contactPhone) {
        doc.text(order.contactPhone, col1X, addrY);
        addrY += 4.2;
    }
    doc.text(addressLines, col1X, addrY);

    doc.text(`Mode: ${formatStatusLabel(order.fulfillmentType || 'AGENT')}`, col2X, rowY + 10);
    doc.text(`Status: ${orderStatus}`, col2X, rowY + 14.5);
    if (order.driverName) {
        doc.text(`Rider: ${order.driverName}`, col2X, rowY + 19);
    }

    doc.text(`AWB: ${order.awbNumber || 'Store Direct'}`, col3X, rowY + 10);
    if (order.couponCode) {
        doc.text(`Coupon: ${order.couponCode}`, col3X, rowY + 14.5);
    }

    // Items Table
    let y = cardTop + metaHeight + 8;
    const drawTableHeader = (topY) => {
        doc.setFillColor(238, 242, 255);
        doc.setDrawColor(199, 210, 254);
        doc.rect(margin, topY, contentW, 8.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(30, 41, 59);
        doc.text('#', margin + 3, topY + 5.7);
        doc.text('ITEM DESCRIPTION', margin + 12, topY + 5.7);
        doc.text('QTY', W - margin - 52, topY + 5.7, { align: 'right' });
        doc.text('RATE', W - margin - 27, topY + 5.7, { align: 'right' });
        doc.text('AMOUNT', W - margin - 3, topY + 5.7, { align: 'right' });
    };

    drawTableHeader(y);
    y += 10;

    (order.items || []).forEach((item, idx) => {
        if (y > 246) {
            doc.addPage();
            y = 20;
            drawTableHeader(y);
            y += 10;
        }
        if (idx % 2 === 0) {
            doc.setFillColor(250, 251, 253);
            doc.rect(margin, y - 2, contentW, 8, 'F');
        }
        const name = item.productName || item.name || `Item #${item.id}`;
        const qty = Number(item.quantity || 1);
        const price = Number(item.unitPrice || item.price || 0);
        const lineTotal = price * qty;
        const truncated = doc.splitTextToSize(name, 94)[0];

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);
        doc.text(String(idx + 1), margin + 3, y + 3.5);
        doc.text(truncated, margin + 12, y + 3.5);
        doc.text(String(qty), W - margin - 52, y + 3.5, { align: 'right' });
        doc.text(formatPdfMoney(price), W - margin - 27, y + 3.5, { align: 'right' });
        doc.setFont('helvetica', 'bold');
        doc.text(formatPdfMoney(lineTotal), W - margin - 3, y + 3.5, { align: 'right' });
        y += 8;
    });

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, W - margin, y);
    y += 6;

    if (y > 235) {
        doc.addPage();
        y = 24;
    }

    // Summary & Totals box (Right) + Payment Note (Left)
    const boxW = 76;
    const boxX = W - margin - boxW;
    const breakdown = [
        ['Subtotal', order.subtotalAmount],
        ['Tax / GST (5%)', order.taxAmount],
        ['Delivery Fee', order.deliveryCharge],
        ['Promo / Discount', order.discountAmount ? -Math.abs(order.discountAmount) : null],
    ].filter(([, v]) => v != null && Number(v) !== 0);

    const boxH = 14 + breakdown.length * 5.8 + 11;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(boxX, y, boxW, boxH, 2.5, 2.5, 'FD');

    let ty = y + 6.5;
    doc.setFontSize(8.5);
    breakdown.forEach(([label, val]) => {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        doc.text(label, boxX + 4, ty);
        const num = Number(val);
        const formatted = num < 0 ? `- ${formatPdfMoney(Math.abs(num))}` : formatPdfMoney(num);
        doc.setTextColor(15, 23, 42);
        doc.text(formatted, boxX + boxW - 4, ty, { align: 'right' });
        ty += 5.8;
    });

    doc.setFillColor(79, 70, 229);
    doc.roundedRect(boxX + 2, ty + 1, boxW - 4, 9.5, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text('GRAND TOTAL', boxX + 5, ty + 7.2);
    doc.text(formatPdfMoney(order.totalAmount || 0), boxX + boxW - 5, ty + 7.2, { align: 'right' });

    // Left-side stamp & note
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Verification & Notes', margin, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Payment Status: ${paymentStatus} (${paymentMethod})`, margin, y + 12);
    if (order.loyaltyPointsRedeemed) {
        doc.text(`Loyalty Redeemed: ${order.loyaltyPointsRedeemed} pts`, margin, y + 17);
    }

    // Footer
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, 272, W - margin, 272);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Thank you for shopping local with OrionCart!', W / 2, 278, { align: 'center' });
    doc.text('Electronically generated tax invoice  •  support@orioncart.in', W / 2, 283, { align: 'center' });

    doc.save(`OrionCart-Invoice-${order.id}.pdf`);
};
