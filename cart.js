/* ============================================================
   Aroma & Grão — Shared cart model (localStorage)
   Used by main.js (index) and checkout.js (checkout)
   ============================================================ */

const CART_KEY = 'aromagrao_cart';
const FREE_SHIPPING_THRESHOLD = 150;
const SHIPPING_FEE = 18.90;

const Cart = {
    get() {
        try {
            const data = JSON.parse(localStorage.getItem(CART_KEY));
            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    },

    save(items) {
        localStorage.setItem(CART_KEY, JSON.stringify(items));
        document.dispatchEvent(new CustomEvent('cart:change', { detail: items }));
    },

    add(product) {
        const items = Cart.get();
        const existing = items.find(i => i.id === product.id);
        if (existing) {
            existing.qty += 1;
        } else {
            items.push({
                id: product.id,
                name: product.name,
                price: product.price,
                img: product.img,
                qty: 1
            });
        }
        Cart.save(items);
    },

    setQty(id, qty) {
        let items = Cart.get();
        if (qty <= 0) {
            items = items.filter(i => i.id !== id);
        } else {
            const item = items.find(i => i.id === id);
            if (item) item.qty = qty;
        }
        Cart.save(items);
    },

    remove(id) {
        Cart.save(Cart.get().filter(i => i.id !== id));
    },

    clear() {
        Cart.save([]);
    },

    count() {
        return Cart.get().reduce((sum, i) => sum + i.qty, 0);
    },

    subtotal() {
        return Cart.get().reduce((sum, i) => sum + i.price * i.qty, 0);
    }
};

/* Format a number as Brazilian Real */
function formatBRL(value) {
    return value.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });
}

/* Shipping fee for a given subtotal (free above threshold) */
function shippingFor(subtotal) {
    return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
}
