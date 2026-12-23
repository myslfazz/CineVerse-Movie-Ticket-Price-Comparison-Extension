/**
 * CineVerse — Self-Contained Interactive HTML5 Canvas Weekly Price Chart
 * Zero external libraries. Strict Manifest V3 CSP compliant.
 */

(function () {
  "use strict";

  const DEFAULT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  class CineVerseChart {
    constructor(canvasId, tooltipId) {
      this.canvas = document.getElementById(canvasId);
      this.tooltip = document.getElementById(tooltipId);
      this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
      this.days = DEFAULT_DAYS.slice();
      this.values = [];
      this.hoveredIndex = -1;
      this.barRects = [];
      this.minIndex = 0;
      this.maxIndex = 0;
      this.avgValue = 0;

      if (this.canvas) {
        this.canvas.addEventListener("mousemove", (e) => this.handleMove(e));
        this.canvas.addEventListener("mouseleave", () => this.handleLeave());
      }
    }

    setData(days, values) {
      this.days = Array.isArray(days) && days.length === 7 ? days : DEFAULT_DAYS.slice();
      this.values = Array.isArray(values) ? values.map((v) => Math.round(Number(v) || 0)) : [];
      this.hoveredIndex = -1;
      if (this.tooltip) {
        this.tooltip.hidden = true;
      }

      if (this.values.length > 0) {
        let minVal = this.values[0];
        let maxVal = this.values[0];
        let minIdx = 0;
        let maxIdx = 0;
        let sum = 0;

        for (let i = 0; i < this.values.length; i += 1) {
          const val = this.values[i];
          sum += val;
          if (val < minVal) {
            minVal = val;
            minIdx = i;
          }
          if (val > maxVal) {
            maxVal = val;
            maxIdx = i;
          }
        }

        this.minIndex = minIdx;
        this.maxIndex = maxIdx;
        this.avgValue = Math.round(sum / this.values.length);
      }

      this.render();
    }

    handleMove(event) {
      if (!this.canvas || this.barRects.length === 0) return;

      const rect = this.canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;

      let found = -1;
      for (let i = 0; i < this.barRects.length; i += 1) {
        const b = this.barRects[i];
        if (x >= b.hitX && x <= b.hitX + b.hitW && y >= 10 && y <= rect.height - 16) {
          found = i;
          break;
        }
      }

      if (found !== this.hoveredIndex) {
        this.hoveredIndex = found;
        this.render();
      }

      if (found >= 0 && this.tooltip) {
        const b = this.barRects[found];
        const value = this.values[found];
        const diffAvg = value - this.avgValue;
        const diffText =
          diffAvg === 0
            ? "On weekly average"
            : diffAvg < 0
              ? `₹${Math.abs(diffAvg)} below avg`
              : `₹${diffAvg} above avg`;

        const tag =
          found === this.minIndex
            ? " · Cheapest day"
            : found === this.maxIndex
              ? " · Peak day"
              : "";

        this.tooltip.textContent = "";
        const topLine = document.createElement("div");
        const dayEl = document.createElement("span");
        dayEl.className = "cv-tooltip-day";
        dayEl.textContent = this.days[found];
        const priceEl = document.createElement("span");
        priceEl.className = "cv-tooltip-price";
        priceEl.textContent = `₹${value}`;
        topLine.appendChild(dayEl);
        topLine.appendChild(priceEl);

        const metaEl = document.createElement("span");
        metaEl.className = "cv-tooltip-meta";
        metaEl.textContent = `${diffText}${tag}`;

        this.tooltip.appendChild(topLine);
        this.tooltip.appendChild(metaEl);

        const clampedLeft = Math.max(58, Math.min(rect.width - 58, b.cx));
        const clampedTop = Math.max(46, b.topY);
        this.tooltip.style.left = `${clampedLeft}px`;
        this.tooltip.style.top = `${clampedTop}px`;
        this.tooltip.hidden = false;
      } else if (this.tooltip) {
        this.tooltip.hidden = true;
      }
    }

    handleLeave() {
      if (this.hoveredIndex !== -1) {
        this.hoveredIndex = -1;
        this.render();
      }
      if (this.tooltip) {
        this.tooltip.hidden = true;
      }
    }

    drawRoundedTopBar(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();
    }

    render() {
      if (!this.canvas || !this.ctx || this.values.length === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssWidth = this.canvas.clientWidth || 368;
      const cssHeight = this.canvas.clientHeight || 206;

      if (this.canvas.width !== Math.round(cssWidth * dpr) || this.canvas.height !== Math.round(cssHeight * dpr)) {
        this.canvas.width = Math.round(cssWidth * dpr);
        this.canvas.height = Math.round(cssHeight * dpr);
      }

      const ctx = this.ctx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const pad = { top: 26, right: 12, bottom: 28, left: 40 };
      const plotW = cssWidth - pad.left - pad.right;
      const plotH = cssHeight - pad.top - pad.bottom;

      const minVal = Math.min(...this.values);
      const maxVal = Math.max(...this.values);
      const span = Math.max(40, maxVal - minVal);
      const yMin = Math.max(0, Math.floor((minVal - span * 0.25) / 20) * 20);
      const yMax = Math.ceil((maxVal + span * 0.18) / 20) * 20;
      const ySpan = Math.max(20, yMax - yMin);

      const getY = (val) => pad.top + plotH - ((val - yMin) / ySpan) * plotH;

      // Grid lines & Y labels
      ctx.font = '500 9.5px "SF Pro Display", "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";

      const gridSteps = 4;
      for (let i = 0; i <= gridSteps; i += 1) {
        const val = Math.round(yMin + (ySpan / gridSteps) * i);
        const gy = getY(val);

        ctx.strokeStyle = i === 0 ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.06)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, gy);
        ctx.lineTo(cssWidth - pad.right, gy);
        ctx.stroke();

        ctx.fillStyle = "#6B7285";
        ctx.fillText(`₹${val}`, pad.left - 7, gy);
      }

      // Weekly average dashed line
      const avgY = getY(this.avgValue);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(245, 166, 35, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, avgY);
      ctx.lineTo(cssWidth - pad.right, avgY);
      ctx.stroke();
      ctx.restore();

      const slotW = plotW / this.values.length;
      const barW = Math.min(28, slotW * 0.56);
      this.barRects = [];

      // Bars
      for (let i = 0; i < this.values.length; i += 1) {
        const val = this.values[i];
        const cx = pad.left + slotW * i + slotW / 2;
        const bx = cx - barW / 2;
        const topY = getY(val);
        const barH = Math.max(4, pad.top + plotH - topY);

        const isMin = i === this.minIndex;
        const isMax = i === this.maxIndex;
        const isHover = i === this.hoveredIndex;

        ctx.save();
        if (isMin) {
          ctx.shadowColor = "rgba(16, 185, 129, 0.65)";
          ctx.shadowBlur = isHover ? 16 : 11;
          const grad = ctx.createLinearGradient(0, topY, 0, pad.top + plotH);
          grad.addColorStop(0, "#34D399");
          grad.addColorStop(1, "rgba(16, 185, 129, 0.25)");
          ctx.fillStyle = grad;
        } else if (isMax) {
          ctx.shadowColor = "rgba(239, 68, 68, 0.45)";
          ctx.shadowBlur = isHover ? 14 : 7;
          const grad = ctx.createLinearGradient(0, topY, 0, pad.top + plotH);
          grad.addColorStop(0, "#F87171");
          grad.addColorStop(1, "rgba(239, 68, 68, 0.22)");
          ctx.fillStyle = grad;
        } else {
          if (isHover) {
            ctx.shadowColor = "rgba(245, 166, 35, 0.45)";
            ctx.shadowBlur = 12;
          }
          const grad = ctx.createLinearGradient(0, topY, 0, pad.top + plotH);
          grad.addColorStop(0, isHover ? "rgba(252, 211, 77, 0.92)" : "rgba(245, 166, 35, 0.52)");
          grad.addColorStop(1, "rgba(245, 166, 35, 0.08)");
          ctx.fillStyle = grad;
        }

        this.drawRoundedTopBar(ctx, bx, topY, barW, barH, 6);
        ctx.restore();

        // Day highlight pill for cheapest day
        if (isMin) {
          ctx.fillStyle = "rgba(16, 185, 129, 0.16)";
          ctx.beginPath();
          ctx.roundRect(cx - 16, pad.top + plotH + 6, 32, 16, 5);
          ctx.fill();
        }

        // X axis label
        ctx.font = isMin || isHover ? '700 10px "SF Pro Display", "Segoe UI", system-ui, sans-serif' : '500 10px "SF Pro Display", "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isMin ? "#6EE7B7" : isMax ? "#FCA5A5" : isHover ? "#FCD34D" : "#9CA3B8";
        ctx.fillText(this.days[i], cx, pad.top + plotH + 14);

        this.barRects.push({
          cx,
          bx,
          barW,
          topY,
          hitX: pad.left + slotW * i,
          hitW: slotW,
        });
      }

      // Smooth trend line overlay
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < this.barRects.length; i += 1) {
        const pt = this.barRects[i];
        if (i === 0) {
          ctx.moveTo(pt.cx, pt.topY);
        } else {
          const prev = this.barRects[i - 1];
          const midX = (prev.cx + pt.cx) / 2;
          ctx.bezierCurveTo(midX, prev.topY, midX, pt.topY, pt.cx, pt.topY);
        }
      }
      ctx.strokeStyle = "#FCD34D";
      ctx.lineWidth = 2;
      ctx.shadowColor = "rgba(245, 166, 35, 0.45)";
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.restore();

      // Trend nodes + cheapest label
      for (let i = 0; i < this.barRects.length; i += 1) {
        const pt = this.barRects[i];
        const isMin = i === this.minIndex;
        const isMax = i === this.maxIndex;
        const isHover = i === this.hoveredIndex;

        ctx.beginPath();
        ctx.arc(pt.cx, pt.topY, isHover ? 5 : isMin ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = isMin ? "#10B981" : isMax ? "#EF4444" : "#F5A623";
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = "#0A0B0F";
        ctx.stroke();

        // Compact price callout on cheapest & hovered nodes
        if (isMin || isHover) {
          ctx.font = '700 9.5px "SF Pro Display", "Segoe UI", system-ui, sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillStyle = isMin ? "#6EE7B7" : "#FCD34D";
          ctx.fillText(`₹${this.values[i]}`, pt.cx, pt.topY - 7);
        }
      }
    }
  }

  window.CineVerseChart = CineVerseChart;
})();
