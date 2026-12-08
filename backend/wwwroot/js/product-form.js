(() => {
  const forms = document.querySelectorAll("[data-product-form]");
  if (!forms.length) return;

  const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  forms.forEach((form) => {
    const price = form.querySelector("[data-product-price]");
    const reference = form.querySelector("[data-reference-price]");
    const cost = form.querySelector("[data-commercial-cost]");
    const margin = form.querySelector("[data-gross-margin]");
    const percentage = form.querySelector("[data-gross-margin-percentage]");

    const refreshSummary = () => {
      const salePrice = Number.parseFloat(price?.value || "0") || 0;
      const referencePrice = Number.parseFloat(reference?.value || "0") || 0;
      const commercialCost = Math.round(referencePrice * 0.7 * 100) / 100;
      const grossMargin = Math.round((salePrice - commercialCost) * 100) / 100;
      const grossMarginPercentage = salePrice <= 0 ? 0 : Math.round((grossMargin / salePrice) * 10000) / 100;

      if (cost) cost.textContent = money.format(commercialCost);
      if (margin) margin.textContent = money.format(grossMargin);
      if (percentage) percentage.textContent = `${grossMarginPercentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
    };

    price?.addEventListener("input", refreshSummary);
    reference?.addEventListener("input", refreshSummary);
    refreshSummary();

    const input = form.querySelector("[data-image-input]");
    const preview = form.querySelector("[data-image-preview]");
    input?.addEventListener("change", () => {
      if (!preview) return;
      preview.replaceChildren();
      Array.from(input.files || []).filter((file) => file.type.startsWith("image/")).forEach((file) => {
        const image = document.createElement("img");
        image.alt = file.name;
        image.src = URL.createObjectURL(file);
        image.onload = () => URL.revokeObjectURL(image.src);
        preview.append(image);
      });
    });
  });
})();
