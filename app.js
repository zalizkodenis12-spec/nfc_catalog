(function () {
  const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

  if (tg) {
    tg.ready();
    tg.expand();
    try {
      tg.setHeaderColor("#ffffff");
      tg.setBackgroundColor("#ffffff");
    } catch (e) {}
  }

  const topNavWrap = document.getElementById("top-nav-wrap");
  const ownerBadge = document.getElementById("owner-badge");
  const tabCatalog = document.getElementById("tab-catalog");
  const tabCart = document.getElementById("tab-cart");
  const cartTabCount = document.getElementById("cart-tab-count");

  const catalogView = document.getElementById("catalog-view");
  const catalogGrid = document.getElementById("catalog-grid");
  const cartView = document.getElementById("cart-view");
  const cartEmpty = document.getElementById("cart-empty");
  const cartContent = document.getElementById("cart-content");
  const cartItemsList = document.getElementById("cart-items-list");
  const cartSummaryLines = document.getElementById("cart-summary-lines");
  const cartTotalPrice = document.getElementById("cart-total-price");
  const goToCatalogBtn = document.getElementById("go-to-catalog-btn");
  const orderNameInput = document.getElementById("order-name");
  const orderUsernameInput = document.getElementById("order-username");
  const orderWishesInput = document.getElementById("order-wishes");
  const submitOrderBtn = document.getElementById("submit-order-btn");
  const orderStatusMsg = document.getElementById("order-status-msg");

  const detailView = document.getElementById("detail-view");
  const backBtn = document.getElementById("back-btn");

  const detailGallery = document.getElementById("detail-gallery");
  const galleryCounter = document.getElementById("gallery-counter");
  const galleryDots = document.getElementById("gallery-dots");
  const prevSlideBtn = document.getElementById("prev-slide-btn");
  const nextSlideBtn = document.getElementById("next-slide-btn");

  const detailTitle = document.getElementById("detail-title");
  const detailPrice = document.getElementById("detail-price");
  const detailTierHint = document.getElementById("detail-tier-hint");
  const tierOptionsContainer = document.getElementById("tier-options");
  const detailDescription = document.getElementById("detail-description");
  const detailSpecs = document.getElementById("detail-specs");
  const detailQtyMinus = document.getElementById("detail-qty-minus");
  const detailQtyValue = document.getElementById("detail-qty-value");
  const detailQtyPlus = document.getElementById("detail-qty-plus");
  const detailAddToCartBtn = document.getElementById("detail-add-to-cart-btn");
  const detailStockBox = document.getElementById("detail-stock-box");

  // Повноекранний перегляд картинки з зумом (Lightbox)
  const lightboxModal = document.getElementById("lightbox-modal");
  const lightboxTrack = document.getElementById("lightbox-track");
  const lightboxCounter = document.getElementById("lightbox-counter");
  const lightboxClose = document.getElementById("lightbox-close");
  const lightboxZoomIn = document.getElementById("lightbox-zoom-in");
  const lightboxZoomOut = document.getElementById("lightbox-zoom-out");
  const lightboxPrev = document.getElementById("lightbox-prev");
  const lightboxNext = document.getElementById("lightbox-next");

  let savedScrollY = 0;
  let currentImages = [];
  let currentImagesCount = 0;
  let currentSlideIndex = 0;
  let lightboxIndex = 0;

  // Стан масштабування (Pinch-to-Zoom & Pan)
  let zoomScale = 1;
  let panX = 0;
  let panY = 0;
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let dragStartX = 0;
  let dragStartY = 0;
  let startPanX = 0;
  let startPanY = 0;
  let isPanning = false;
  let lastTapTime = 0;

  const CART_STORAGE_KEY = "dws_nfc_cart_v1";
  const OWNER_USERNAME = "SCA_MSTER_190";
  let activeTab = "catalog";
  let currentProduct = null;
  let detailQty = 1;
  let addFeedbackTimer = null;

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && typeof item.productId === "number" && item.qty > 0);
    } catch {
      return [];
    }
  }

  let cart = loadCart();

  function saveCart() {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {}
    updateCartBadge();
  }

  function updateCartBadge() {
    const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
    if (totalCount > 0) {
      cartTabCount.textContent = String(totalCount);
      cartTabCount.classList.remove("hidden");
    } else {
      cartTabCount.textContent = "0";
      cartTabCount.classList.add("hidden");
    }
  }

  function getTiersForProduct(product) {
    return PRICING_TIERS[product.pricingType] || PRICING_TIERS.large_card;
  }

  function getUnitPriceForQty(product, qty) {
    const tiers = getTiersForProduct(product);
    let unitPrice = tiers[0].price;
    for (let i = 0; i < tiers.length; i++) {
      const minQty = typeof tiers[i].minQty === "number" ? tiers[i].minQty : 1;
      if (qty >= minQty) {
        unitPrice = tiers[i].price;
      }
    }
    return unitPrice;
  }

  function switchTab(tabName) {
    activeTab = tabName === "cart" ? "cart" : "catalog";
    const isCart = activeTab === "cart";

    tabCatalog.classList.toggle("active", !isCart);
    tabCatalog.setAttribute("aria-selected", String(!isCart));
    tabCart.classList.toggle("active", isCart);
    tabCart.setAttribute("aria-selected", String(isCart));

    catalogView.classList.toggle("hidden", isCart);
    cartView.classList.toggle("hidden", !isCart);
    cartView.setAttribute("aria-hidden", String(!isCart));

    if (isCart) {
      renderCart();
    }
    window.scrollTo(0, 0);
  }

  function initTelegramUser() {
    const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user : null;
    if (!user) return;

    const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
    if (fullName && !orderNameInput.value) {
      orderNameInput.value = fullName;
    }
    if (user.username && !orderUsernameInput.value) {
      orderUsernameInput.value = `@${user.username}`;
    }

    if (user.username && user.username.toLowerCase() === OWNER_USERNAME.toLowerCase()) {
      ownerBadge.classList.remove("hidden");
    }
  }

  // Відображення сітки карток у каталозі
  function renderCatalog() {
    catalogGrid.innerHTML = "";

    PRODUCTS.forEach((product) => {
      const tiers = getTiersForProduct(product);
      const basePrice = tiers[0].price;
      const firstImage = product.images && product.images.length > 0 ? product.images[0] : "";

      const card = document.createElement("article");
      card.className = "product-card";
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");

      card.innerHTML = `
        <div class="product-card-image-wrap">
          ${firstImage ? `<img class="product-card-image" src="${firstImage}" alt="${product.name}" loading="lazy" />` : ""}
        </div>
        <h3 class="product-card-title">${product.name}</h3>
        <div class="product-card-price">${basePrice} грн / шт</div>
      `;

      card.addEventListener("click", () => {
        openProductDetail(product);
      });

      catalogGrid.appendChild(card);
    });
  }

  // Відкриття повноекранної картки товару
  function openProductDetail(product) {
    currentProduct = product;
    detailQty = 1;
    detailQtyValue.textContent = "1";
    if (addFeedbackTimer) {
      clearTimeout(addFeedbackTimer);
      addFeedbackTimer = null;
    }
    detailAddToCartBtn.textContent = "Додати в кошик";

    savedScrollY = window.scrollY || document.documentElement.scrollTop;

    if (tg && tg.HapticFeedback) {
      try {
        tg.HapticFeedback.impactOccurred("light");
      } catch (e) {}
    }

    // 1. Фотогалерея
    const images = product.images && product.images.length > 0 ? product.images : [];
    currentImages = images;
    currentImagesCount = images.length;
    currentSlideIndex = 0;

    detailGallery.innerHTML = "";
    galleryDots.innerHTML = "";

    images.forEach((imgSrc, idx) => {
      const slide = document.createElement("div");
      slide.className = "gallery-slide";
      slide.innerHTML = `<img src="${imgSrc}" alt="${product.name} — фото ${idx + 1}" />`;
      slide.addEventListener("click", () => openLightbox(idx));
      detailGallery.appendChild(slide);

      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "gallery-dot" + (idx === 0 ? " active" : "");
      dot.setAttribute("aria-label", `Фото ${idx + 1}`);
      dot.addEventListener("click", (e) => {
        e.stopPropagation();
        scrollToSlide(idx);
      });
      galleryDots.appendChild(dot);
    });

    const showNavControls = images.length > 1;
    prevSlideBtn.style.display = showNavControls ? "flex" : "none";
    nextSlideBtn.style.display = showNavControls ? "flex" : "none";
    galleryDots.style.display = showNavControls ? "flex" : "none";
    updateGalleryIndicators(0);

    // 2. Назва
    detailTitle.textContent = product.name;

    // 3. Ціна та вибір тиражу
    const tiers = getTiersForProduct(product);
    tierOptionsContainer.innerHTML = "";

    function selectTier(tierIndex, withHaptic) {
      const selected = tiers[tierIndex];
      detailPrice.textContent = `${selected.price} грн / шт`;
      detailTierHint.textContent = `(тираж ${selected.label})`;

      const buttons = tierOptionsContainer.querySelectorAll(".tier-btn");
      buttons.forEach((btn, idx) => {
        btn.classList.toggle("active", idx === tierIndex);
      });

      if (withHaptic && tg && tg.HapticFeedback) {
        try {
          tg.HapticFeedback.selectionChanged();
        } catch (e) {}
      }
    }

    tiers.forEach((tier, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tier-btn" + (idx === 0 ? " active" : "");
      btn.innerHTML = `
        <span class="tier-btn-range">${tier.label}</span>
        <span class="tier-btn-price">${tier.price} грн/шт</span>
      `;
      btn.addEventListener("click", () => selectTier(idx, true));
      tierOptionsContainer.appendChild(btn);
    });

    selectTier(0, false);

    // 4. Опис
    detailDescription.textContent = product.description;

    // 5. Рівно 5 характеристик
    detailSpecs.innerHTML = "";
    const fiveSpecs = (product.specs || []).slice(0, 5);
    fiveSpecs.forEach((spec) => {
      const li = document.createElement("li");
      li.className = "spec-item";
      li.innerHTML = `
        <span class="spec-label">${spec.label}</span>
        <span class="spec-value">${spec.value}</span>
      `;
      detailSpecs.appendChild(li);
    });

    // 6. Статус наявності в самому низу під характеристиками
    const isInStock = product.inStock !== false;
    detailStockBox.textContent = isInStock ? "Є в наявності" : "Немає в наявності";
    detailStockBox.classList.toggle("out-of-stock", !isInStock);
    detailAddToCartBtn.disabled = !isInStock;

    // Перемикаємо видимість екранів
    topNavWrap.classList.add("hidden");
    catalogView.classList.add("hidden");
    cartView.classList.add("hidden");
    detailView.classList.remove("hidden");
    detailView.setAttribute("aria-hidden", "false");
    window.scrollTo(0, 0);
    detailGallery.scrollLeft = 0;

    if (tg && tg.BackButton) {
      try {
        tg.BackButton.show();
      } catch (e) {}
    }

    if (window.history && window.history.pushState) {
      window.history.pushState({ view: "detail", id: product.id }, "");
    }
  }

  // Отримання поточної активної картинки в Lightbox
  function getActiveLightboxImage() {
    const slides = lightboxTrack.querySelectorAll(".lightbox-slide img");
    return slides[lightboxIndex] || null;
  }

  function applyZoomTransform() {
    const img = getActiveLightboxImage();
    if (!img) return;
    if (zoomScale <= 1.02) {
      zoomScale = 1;
      panX = 0;
      panY = 0;
      lightboxTrack.classList.remove("zoomed");
    } else {
      lightboxTrack.classList.add("zoomed");
    }
    img.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${zoomScale})`;
  }

  function resetZoom() {
    zoomScale = 1;
    panX = 0;
    panY = 0;
    lightboxTrack.classList.remove("zoomed");
    const imgs = lightboxTrack.querySelectorAll(".lightbox-slide img");
    imgs.forEach((img) => {
      img.style.transform = "translate3d(0px, 0px, 0) scale(1)";
    });
  }

  function setZoomLevel(newScale) {
    zoomScale = Math.max(1, Math.min(4, newScale));
    if (zoomScale === 1) {
      panX = 0;
      panY = 0;
    }
    applyZoomTransform();
  }

  // Повноекранне відкриття фото (Lightbox)
  function openLightbox(startIndex) {
    if (!currentImages.length) return;
    lightboxTrack.innerHTML = "";
    resetZoom();

    currentImages.forEach((imgSrc, idx) => {
      const slide = document.createElement("div");
      slide.className = "lightbox-slide";
      slide.innerHTML = `<img src="${imgSrc}" alt="Фото ${idx + 1}" />`;
      slide.addEventListener("click", (e) => {
        if (e.target === slide && zoomScale === 1) closeLightbox();
      });
      lightboxTrack.appendChild(slide);
    });

    const showNav = currentImages.length > 1;
    lightboxPrev.style.display = showNav ? "flex" : "none";
    lightboxNext.style.display = showNav ? "flex" : "none";

    lightboxModal.classList.remove("hidden");
    lightboxModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    requestAnimationFrame(() => {
      const w = lightboxTrack.clientWidth;
      lightboxTrack.scrollTo({ left: startIndex * w, behavior: "instant" });
      updateLightboxCounter(startIndex);
    });
  }

  function closeLightbox() {
    if (lightboxModal.classList.contains("hidden")) return;
    resetZoom();
    lightboxModal.classList.add("hidden");
    lightboxModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    scrollToSlide(lightboxIndex);
  }

  function updateLightboxCounter(idx) {
    if (idx !== lightboxIndex) {
      resetZoom();
    }
    lightboxIndex = idx;
    lightboxCounter.textContent = `${idx + 1} / ${Math.max(1, currentImages.length)}`;
  }

  function scrollToLightboxSlide(idx) {
    if (!currentImages.length) return;
    resetZoom();
    const clamped = Math.max(0, Math.min(idx, currentImages.length - 1));
    const w = lightboxTrack.clientWidth;
    lightboxTrack.scrollTo({ left: clamped * w, behavior: "smooth" });
  }

  lightboxTrack.addEventListener("scroll", () => {
    if (zoomScale > 1) return;
    const w = lightboxTrack.clientWidth;
    if (!w) return;
    const idx = Math.round(lightboxTrack.scrollLeft / w);
    if (idx !== lightboxIndex && idx >= 0 && idx < currentImages.length) {
      updateLightboxCounter(idx);
    }
  });

  // Підтримка Pinch-to-Zoom двома пальцями, переміщення та подвійного тапу
  function getTouchDist(t1, t2) {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  }

  lightboxTrack.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 2) {
        isPanning = false;
        pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
        pinchStartScale = zoomScale;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapTime < 280) {
          // Подвійний тап — наближення / віддалення
          e.preventDefault();
          setZoomLevel(zoomScale > 1 ? 1 : 2.5);
          lastTapTime = 0;
          return;
        }
        lastTapTime = now;

        if (zoomScale > 1) {
          isPanning = true;
          dragStartX = e.touches[0].clientX;
          dragStartY = e.touches[0].clientY;
          startPanX = panX;
          startPanY = panY;
        }
      }
    },
    { passive: false }
  );

  lightboxTrack.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const ratio = dist / pinchStartDist;
        setZoomLevel(pinchStartScale * ratio);
      } else if (e.touches.length === 1 && isPanning && zoomScale > 1) {
        e.preventDefault();
        panX = startPanX + (e.touches[0].clientX - dragStartX);
        panY = startPanY + (e.touches[0].clientY - dragStartY);
        applyZoomTransform();
      }
    },
    { passive: false }
  );

  lightboxTrack.addEventListener("touchend", (e) => {
    if (e.touches.length < 2) {
      pinchStartDist = 0;
    }
    if (e.touches.length === 0) {
      isPanning = false;
    }
  });

  // Колесо мишки та кнопки + / - для зуму
  lightboxTrack.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      setZoomLevel(zoomScale + delta);
    },
    { passive: false }
  );

  lightboxZoomIn.addEventListener("click", () => setZoomLevel(zoomScale + 0.6));
  lightboxZoomOut.addEventListener("click", () => setZoomLevel(zoomScale - 0.6));

  lightboxClose.addEventListener("click", closeLightbox);
  lightboxPrev.addEventListener("click", () => {
    const target = lightboxIndex > 0 ? lightboxIndex - 1 : currentImages.length - 1;
    scrollToLightboxSlide(target);
  });
  lightboxNext.addEventListener("click", () => {
    const target = lightboxIndex < currentImages.length - 1 ? lightboxIndex + 1 : 0;
    scrollToLightboxSlide(target);
  });

  // Повернення в каталог
  function closeProductDetail(fromPopState) {
    if (!lightboxModal.classList.contains("hidden")) {
      closeLightbox();
      return;
    }
    if (detailView.classList.contains("hidden")) return;

    detailView.classList.add("hidden");
    detailView.setAttribute("aria-hidden", "true");
    topNavWrap.classList.remove("hidden");
    if (activeTab === "cart") {
      cartView.classList.remove("hidden");
    } else {
      catalogView.classList.remove("hidden");
    }

    if (tg && tg.BackButton) {
      try {
        tg.BackButton.hide();
      } catch (e) {}
    }

    window.scrollTo(0, savedScrollY);

    if (!fromPopState && window.history && window.history.state && window.history.state.view === "detail") {
      try {
        window.history.back();
      } catch (e) {}
    }
  }

  function scrollToSlide(index) {
    if (currentImagesCount <= 0) return;
    const clamped = Math.max(0, Math.min(index, currentImagesCount - 1));
    const slideWidth = detailGallery.clientWidth;
    detailGallery.scrollTo({
      left: clamped * slideWidth,
      behavior: "smooth"
    });
  }

  function updateGalleryIndicators(activeIndex) {
    currentSlideIndex = activeIndex;
    galleryCounter.textContent = currentImagesCount > 0 ? `${activeIndex + 1} / ${currentImagesCount}` : "0 / 0";

    const dots = galleryDots.querySelectorAll(".gallery-dot");
    dots.forEach((dot, idx) => {
      dot.classList.toggle("active", idx === activeIndex);
    });
  }

  detailGallery.addEventListener("scroll", () => {
    const slideWidth = detailGallery.clientWidth;
    if (!slideWidth) return;
    const newIndex = Math.round(detailGallery.scrollLeft / slideWidth);
    if (newIndex !== currentSlideIndex && newIndex >= 0 && newIndex < currentImagesCount) {
      updateGalleryIndicators(newIndex);
    }
  });

  prevSlideBtn.addEventListener("click", () => {
    const target = currentSlideIndex > 0 ? currentSlideIndex - 1 : currentImagesCount - 1;
    scrollToSlide(target);
  });

  nextSlideBtn.addEventListener("click", () => {
    const target = currentSlideIndex < currentImagesCount - 1 ? currentSlideIndex + 1 : 0;
    scrollToSlide(target);
  });

  backBtn.addEventListener("click", () => closeProductDetail(false));

  if (tg && tg.BackButton) {
    try {
      tg.BackButton.onClick(() => closeProductDetail(false));
    } catch (e) {}
  }

  window.addEventListener("popstate", () => {
    if (!lightboxModal.classList.contains("hidden")) {
      closeLightbox();
      return;
    }
    if (!detailView.classList.contains("hidden")) {
      closeProductDetail(true);
    }
  });

  function addToCart(productId, qty) {
    const existing = cart.find((item) => item.productId === productId);
    if (existing) {
      existing.qty += qty;
    } else {
      cart.push({ productId, qty });
    }
    saveCart();
  }

  function updateCartItemQty(productId, delta) {
    const idx = cart.findIndex((item) => item.productId === productId);
    if (idx === -1) return;
    cart[idx].qty += delta;
    if (cart[idx].qty <= 0) {
      cart.splice(idx, 1);
    }
    saveCart();
    renderCart();
  }

  function removeCartItem(productId) {
    cart = cart.filter((item) => item.productId !== productId);
    saveCart();
    renderCart();
  }

  function formatDateNow() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const dd = pad(now.getDate());
    const mm = pad(now.getMonth() + 1);
    const yy = String(now.getFullYear()).slice(-2);
    const hh = pad(now.getHours());
    const min = pad(now.getMinutes());
    const sec = pad(now.getSeconds());
    return `${dd}.${mm}.${yy}, ${hh}:${min}:${sec}`;
  }

  function renderCart() {
    orderStatusMsg.classList.add("hidden");
    orderStatusMsg.textContent = "";

    const validItems = cart
      .map((entry) => {
        const product = PRODUCTS.find((p) => p.id === entry.productId);
        if (!product) return null;
        const unitPrice = getUnitPriceForQty(product, entry.qty);
        const subtotal = unitPrice * entry.qty;
        return { product, qty: entry.qty, unitPrice, subtotal };
      })
      .filter(Boolean);

    if (validItems.length === 0) {
      cartEmpty.classList.remove("hidden");
      cartContent.classList.add("hidden");
      return;
    }

    cartEmpty.classList.add("hidden");
    cartContent.classList.remove("hidden");
    cartItemsList.innerHTML = "";
    cartSummaryLines.innerHTML = "";

    let grandTotal = 0;

    validItems.forEach(({ product, qty, unitPrice, subtotal }) => {
      grandTotal += subtotal;
      const firstImage = product.images && product.images.length > 0 ? product.images[0] : "";

      const card = document.createElement("div");
      card.className = "cart-item-card";
      card.innerHTML = `
        <div class="cart-item-img-wrap">
          ${firstImage ? `<img class="cart-item-img" src="${firstImage}" alt="${product.name}" />` : ""}
        </div>
        <div class="cart-item-body">
          <div class="cart-item-top">
            <div class="cart-item-title">${product.name}</div>
            <button class="cart-item-remove" type="button" aria-label="Видалити">×</button>
          </div>
          <div class="cart-item-unit-price">${unitPrice} грн / шт</div>
          <div class="cart-item-bottom">
            <div class="qty-stepper cart-item-stepper">
              <button class="qty-btn cart-minus" type="button" aria-label="Зменшити">−</button>
              <span class="qty-value">${qty}</span>
              <button class="qty-btn cart-plus" type="button" aria-label="Збільшити">+</button>
            </div>
            <div class="cart-item-subtotal">${subtotal} грн</div>
          </div>
        </div>
      `;

      card.querySelector(".cart-minus").addEventListener("click", () => updateCartItemQty(product.id, -1));
      card.querySelector(".cart-plus").addEventListener("click", () => updateCartItemQty(product.id, 1));
      card.querySelector(".cart-item-remove").addEventListener("click", () => removeCartItem(product.id));

      cartItemsList.appendChild(card);

      const line = document.createElement("div");
      line.className = "cart-summary-line";
      line.innerHTML = `
        <span class="cart-summary-line-name">${product.name} × ${qty} шт</span>
        <span class="cart-summary-line-sum">${subtotal} грн</span>
      `;
      cartSummaryLines.appendChild(line);
    });

    cartTotalPrice.textContent = `${grandTotal} грн`;
  }

  detailQtyMinus.addEventListener("click", () => {
    if (detailQty > 1) {
      detailQty -= 1;
      detailQtyValue.textContent = String(detailQty);
    }
  });

  detailQtyPlus.addEventListener("click", () => {
    detailQty += 1;
    detailQtyValue.textContent = String(detailQty);
  });

  detailAddToCartBtn.addEventListener("click", () => {
    if (!currentProduct || currentProduct.inStock === false) return;
    addToCart(currentProduct.id, detailQty);
    if (tg && tg.HapticFeedback) {
      try {
        tg.HapticFeedback.notificationOccurred("success");
      } catch (e) {}
    }
    detailAddToCartBtn.textContent = "Додано в кошик ✓";
    if (addFeedbackTimer) clearTimeout(addFeedbackTimer);
    addFeedbackTimer = setTimeout(() => {
      detailAddToCartBtn.textContent = "Додати в кошик";
    }, 1400);
  });

  tabCatalog.addEventListener("click", () => switchTab("catalog"));
  tabCart.addEventListener("click", () => switchTab("cart"));
  goToCatalogBtn.addEventListener("click", () => switchTab("catalog"));

  submitOrderBtn.addEventListener("click", async () => {
    const validItems = cart
      .map((entry) => {
        const product = PRODUCTS.find((p) => p.id === entry.productId);
        if (!product) return null;
        const unitPrice = getUnitPriceForQty(product, entry.qty);
        return {
          id: product.id,
          name: product.name,
          qty: entry.qty,
          unitPrice,
          subtotal: unitPrice * entry.qty
        };
      })
      .filter(Boolean);

    if (validItems.length === 0) return;

    const total = validItems.reduce((sum, item) => sum + item.subtotal, 0);
    const customerName = orderNameInput.value.trim() || "Не вказано";
    let customerUsername = orderUsernameInput.value.trim();
    if (customerUsername && !customerUsername.startsWith("@")) {
      customerUsername = `@${customerUsername}`;
    }
    if (!customerUsername) customerUsername = "не вказано";
    const wishes = orderWishesInput.value.trim() || "не вказано";
    const clientDateStr = formatDateNow();

    submitOrderBtn.disabled = true;
    submitOrderBtn.textContent = "Надсилання...";
    orderStatusMsg.classList.add("hidden");

    const orderLinesText = validItems
      .map((i) => `— ${i.name} × ${i.qty} шт — ${i.subtotal} грн`)
      .join("\n");

    const formattedMessage =
      `🚀 НОВА ЗАЯВКА З САЙТУ DWS Cards!\n\n` +
      `👤 Клієнт: ${customerName}\n` +
      `💬 Telegram: ${customerUsername}\n` +
      `🛒 Замовлення:\n` +
      `${orderLinesText}\n` +
      `💰 Разом: ${total} грн\n` +
      `📝 Побажання: ${wishes}\n\n` +
      `🕐 Дата та час: ${clientDateStr}`;

    let sentViaApi = false;
    try {
      const resp = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          initData: tg && tg.initData ? tg.initData : "",
          customerName,
          customerUsername,
          wishes,
          items: validItems,
          total,
          clientDateStr
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.ok) {
          sentViaApi = true;
        }
      }
    } catch {}

    if (sentViaApi) {
      cart = [];
      saveCart();
      renderCart();
      cartEmpty.classList.remove("hidden");
      cartEmpty.querySelector(".cart-empty-title").textContent = "Заявку надіслано!";
      cartEmpty.querySelector(".cart-empty-text").textContent =
        "Дякуємо! Замовлення передано власнику (@SCA_MSTER_190).";
      if (tg && tg.HapticFeedback) {
        try {
          tg.HapticFeedback.notificationOccurred("success");
        } catch (e) {}
      }
    } else {
      // Fallback: відкриваємо чат з власником у Telegram з готовим текстом заявки
      const tgShareUrl = `https://t.me/${OWNER_USERNAME}?text=${encodeURIComponent(formattedMessage)}`;
      if (tg && typeof tg.openTelegramLink === "function") {
        tg.openTelegramLink(tgShareUrl);
      } else {
        window.open(tgShareUrl, "_blank", "noopener,noreferrer");
      }
      orderStatusMsg.textContent = "Відкрито Telegram для надсилання заявки власнику (@SCA_MSTER_190).";
      orderStatusMsg.classList.remove("hidden");
    }

    submitOrderBtn.disabled = false;
    submitOrderBtn.textContent = "Оформити заявку";
  });

  initTelegramUser();
  updateCartBadge();
  renderCatalog();
})();
