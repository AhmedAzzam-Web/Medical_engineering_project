/* =============================================
   HOME HEALTHCARE PLATFORM — MAIN SCRIPT
   ============================================= */

(function () {
  "use strict";

  // ── DOM References ──
  const form = document.getElementById("health-form");
  const submitBtn = document.getElementById("submit-btn");
  const btnText = submitBtn.querySelector(".btn-text");
  const btnLoader = submitBtn.querySelector(".btn-loader");
  const resultsCard = document.getElementById("results-card");
  const errorToast = document.getElementById("error-toast");
  const errorText = document.getElementById("error-text");

  // Form inputs
  const ageInput = document.getElementById("age");
  const weightInput = document.getElementById("weight");
  const bpInput = document.getElementById("bp");
  const sugarInput = document.getElementById("sugar");
  const xrayInput = document.getElementById("xray");
  const apiKeyInput = document.getElementById("api-key");

  // Upload preview
  const uploadArea = document.getElementById("upload-area");
  const uploadContent = document.getElementById("upload-content");
  const uploadPreview = document.getElementById("upload-preview");
  const previewImg = document.getElementById("preview-img");
  const removeBtn = document.getElementById("remove-xray");

  // Results elements
  const healthIndex = document.getElementById("health-index");
  const healthIcon = document.getElementById("health-icon");
  const healthLabel = document.getElementById("health-label");
  const ringFill = document.getElementById("ring-fill");
  const vitalsText = document.getElementById("vitals-text");
  const xrayText = document.getElementById("xray-text");
  const tipsList = document.getElementById("tips-list");
  const disclaimerText = document.getElementById("disclaimer-text");

  // ── State ──
  let xrayBase64 = null;
  let xrayMimeType = null;
  let errorTimeout = null;

  // ── Utility: Read image as Base64 ──
  function readImageAsBase64(file) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);

      const reader = new FileReader();
      reader.onload = () => {
        // result is like "data:image/png;base64,iVBOR..."
        const dataUrl = reader.result;
        const base64 = dataUrl.split(",")[1];
        const mime = dataUrl.split(":")[1].split(";")[0];
        resolve({ base64, mime });
      };
      reader.onerror = () => reject(new Error("فشل في قراءة الصورة"));
      reader.readAsDataURL(file);
    });
  }

  // ── Upload Handling ──
  xrayInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validate size (10 MB)
    if (file.size > 10 * 1024 * 1024) {
      showError("حجم الصورة يتجاوز 10MB");
      xrayInput.value = "";
      return;
    }

    try {
      const result = await readImageAsBase64(file);
      xrayBase64 = result.base64;
      xrayMimeType = result.mime;

      // Show preview
      previewImg.src = URL.createObjectURL(file);
      uploadContent.style.display = "none";
      uploadPreview.style.display = "flex";
    } catch {
      showError("فشل في قراءة الصورة");
    }
  });

  removeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    clearXray();
  });

  function clearXray() {
    xrayBase64 = null;
    xrayMimeType = null;
    xrayInput.value = "";
    previewImg.src = "";
    uploadContent.style.display = "";
    uploadPreview.style.display = "none";
  }

  // Drag-and-drop highlight
  ["dragenter", "dragover"].forEach((evt) => {
    uploadArea.addEventListener(evt, (e) => {
      e.preventDefault();
      uploadArea.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    uploadArea.addEventListener(evt, () => {
      uploadArea.classList.remove("drag-over");
    });
  });

  // ── Error Toast ──
  function showError(msg) {
    errorText.textContent = msg;
    errorToast.style.display = "flex";
    if (errorTimeout) clearTimeout(errorTimeout);
    errorTimeout = setTimeout(() => {
      errorToast.style.display = "none";
    }, 5000);
  }

  // ── Loading State ──
  function setLoading(isLoading) {
    submitBtn.disabled = isLoading;
    btnText.style.display = isLoading ? "none" : "";
    btnLoader.style.display = isLoading ? "flex" : "none";
  }

  // ── Build Gemini API Payload ──
  function buildPayload(age, weight, bp, sugar) {
    const promptText = `أنت مساعد طبي ذكي يعمل كواجهة خلفية لمنصة رعاية صحية. قم بتحليل البيانات الحيوية وصورة الأشعة المرفقة (إن وجدت). 
يجب أن يكون ردك عبارة عن كود JSON صالح (Valid JSON) فقط لا غير بدون أي نصوص إضافية أو Markdown.
هيكل الـ JSON المطلوب حصرياً:
{
  "health_index_color": "اختر فقط (green) أو (yellow) أو (red)",
  "vitals_analysis": "تحليل مبسط في جملة واحدة للأرقام المدخلة",
  "xray_finding": "أبرز الملاحظات في الأشعة في سطر واحد (أو 'لا توجد أشعة')",
  "medical_tips": ["نصيحة 1", "نصيحة 2"],
  "disclaimer": "تنبيه: هذا التحليل مبدئي ولا يغني عن الطبيب."
}
البيانات: العمر: ${age}، الوزن: ${weight}، ضغط الدم: ${bp}، السكر: ${sugar}.`;

    const parts = [{ text: promptText }];

    // Attach X-ray image if available
    if (xrayBase64 && xrayMimeType) {
      parts.push({
        inline_data: {
          mime_type: xrayMimeType,
          data: xrayBase64,
        },
      });
    }

    return {
      contents: [
        {
          parts: parts,
        },
      ],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024,
      },
    };
  }

  // ── Call Gemini API ──
  async function callGeminiAPI(payload, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      const errMsg =
        errBody?.error?.message || `خطأ من الخادم: ${response.status}`;
      throw new Error(errMsg);
    }

    const data = await response.json();

    // Extract text from response
    const text =
      data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!text) {
      throw new Error("لم يتم استلام رد صالح من الخادم");
    }

    return text;
  }

  // ── Parse JSON from API response ──
  function parseResponse(rawText) {
    // Strip markdown code fences if present
    let cleaned = rawText.trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
    cleaned = cleaned.trim();

    try {
      return JSON.parse(cleaned);
    } catch {
      throw new Error("فشل في تحليل رد الذكاء الاصطناعي. يُرجى المحاولة مرة أخرى.");
    }
  }

  // ── Render Results ──
  function renderResults(result) {
    // Health Index color
    const color = (result.health_index_color || "green").toLowerCase();
    healthIndex.className = "health-index";

    const colorClass =
      color === "red" ? "bg-red" : color === "yellow" ? "bg-yellow" : "bg-green";
    healthIndex.classList.add(colorClass);

    // Icon & label
    const icons = {
      green: "✔",
      yellow: "⚠",
      red: "✖",
    };
    const labels = {
      green: "حالة جيدة",
      yellow: "يحتاج متابعة",
      red: "يحتاج اهتمام فوري",
    };

    healthIcon.textContent = icons[color] || icons.green;
    healthLabel.textContent = labels[color] || labels.green;

    // Ring animation
    const circumference = 2 * Math.PI * 52; // r=52
    const fillPercent = color === "green" ? 100 : color === "yellow" ? 60 : 25;
    ringFill.style.strokeDasharray = `${circumference}`;
    ringFill.style.strokeDashoffset = `${circumference - (circumference * fillPercent) / 100}`;

    // Vitals analysis
    vitalsText.textContent = result.vitals_analysis || "—";

    // X-ray finding
    xrayText.textContent = result.xray_finding || "لا توجد أشعة";

    // Medical tips
    tipsList.innerHTML = "";
    const tips = result.medical_tips || [];
    tips.forEach((tip) => {
      const li = document.createElement("li");
      li.textContent = tip;
      tipsList.appendChild(li);
    });

    // Disclaimer
    disclaimerText.textContent =
      result.disclaimer || "تنبيه: هذا التحليل مبدئي ولا يغني عن الطبيب.";

    // Show results card
    resultsCard.style.display = "";
    resultsCard.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ── Form Submit Handler ──
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const age = ageInput.value.trim();
    const weight = weightInput.value.trim();
    const bp = bpInput.value.trim();
    const sugar = sugarInput.value.trim();
    const apiKey = apiKeyInput.value.trim();

    // Basic validation
    if (!age || !weight || !bp || !sugar) {
      showError("يرجى تعبئة جميع الحقول المطلوبة.");
      return;
    }

    if (!apiKey) {
      showError("يرجى إدخال مفتاح Gemini API.");
      return;
    }

    setLoading(true);
    resultsCard.style.display = "none";

    try {
      const payload = buildPayload(age, weight, bp, sugar);
      const rawText = await callGeminiAPI(payload, apiKey);
      const parsed = parseResponse(rawText);
      renderResults(parsed);
    } catch (err) {
      showError(err.message || "حدث خطأ غير متوقع. حاول مرة أخرى.");
      console.error("Healthcare Platform Error:", err);
    } finally {
      setLoading(false);
    }
  });
})();
