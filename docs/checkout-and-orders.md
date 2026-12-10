# Cart, wishlist, checkout and orders

All of it is per signed-in customer and stored in PostgreSQL. Money is integer minor units (paise).

| Area      | Endpoints                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| Cart      | `GET /cart`, `POST /cart/items`, `PUT/DELETE /cart/items/{product_id}`, `DELETE /cart`                      |
| Wishlist  | `GET /wishlist`, `PUT/DELETE /wishlist/{product_id}`                                                        |
| Addresses | `GET/POST /addresses`, `PUT/DELETE /addresses/{id}` (first address becomes the default)                     |
| Checkout  | `GET /checkout/config` (public), `POST /checkout/quote` (totals + coupon check)                             |
| Orders    | `POST /orders`, `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/cancel`, `POST /orders/{id}/sync-payment` |
| Stripe    | `POST /payments/stripe/webhook` (not in Swagger)                                                            |

## Rules the server enforces

- Prices come from the products table at order time, never from the browser. The order stores a snapshot of items, prices and the address.
- Stock is reserved atomically (`UPDATE ... WHERE stock >= qty`), so two buyers can't oversell the last item. Cancelling puts stock, the coupon use and the sold count back.
- Send an `Idempotency-Key` header with `POST /orders`: a retry or double-click returns the same order. The web app does this.
- Shipping is `SHIPPING_FLAT` unless the subtotal reaches `FREE_SHIPPING_ABOVE` (judged before the coupon).
- Customers can cancel only while an order is `pending`. Paid/processing orders need an admin (refunds are not built yet).
- Cash on delivery orders start `pending` and count as sold immediately. Card orders are `pending` until Stripe confirms payment, then `paid`.

## Stripe (optional)

Without keys the card option is greyed out and only cash on delivery works.

`apps/api/.env`
```
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
WEB_URL=http://localhost:3001      # the origin Stripe sends customers back to (default http://localhost:3000)
```
Local webhook: `stripe listen --forward-to localhost:8000/api/v1/payments/stripe/webhook` prints the `whsec_` value.
Even with no webhook, the order page calls `sync-payment` when the customer returns from Stripe, which asks Stripe directly.
Use test card `4242 4242 4242 4242`. Other settings: `CURRENCY`, `MAX_CART_QUANTITY`.

## Coupons

Managed at `/admin/coupons`: percent or fixed amount, minimum order, max uses, expiry and an active switch. Codes are stored in upper case and can't be changed after creation. A coupon that has been used can't be deleted (deactivate it instead), and max uses can't go below the times it has already been used.

## Admin side

| Screen            | What it does                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `/admin`          | Live revenue, orders, customers, 7-day revenue bars, orders by status, recent orders, low stock (5 or fewer). |
| `/admin/orders`   | Search by order number, name, phone or email; filter by status. Detail page moves an order along.         |
| `/admin/users`    | Customers and admins with order counts and spend. Deactivate/reactivate (signs the user out immediately). |

Order lifecycle an admin can drive (anything else is rejected with 409):

```
COD:   pending -> processing -> shipped -> delivered      (pending/processing can be cancelled; delivered marks cash collected)
Card:  pending -> (Stripe confirms) paid -> processing -> shipped -> delivered
       (unpaid card orders can be cancelled; paid ones cannot: refund in the Stripe dashboard, refunds aren't built)
```
Every step is added to the order's history, and an optional note is shown to the customer. Cancelling returns stock.
"Revenue" counts confirmed orders only: paid, processing, shipped, delivered. You can't deactivate your own account.

## Reviews

- Anyone can read reviews and the rating summary on a product page (`GET /catalog/products/{slug}/reviews`).
- Only a customer with a **delivered** order containing the product can write one (cancelled or in-transit orders don't count). One review per customer per product; saving again edits it. Customers can delete their own.
- Reviewers show as first name + last initial ("Asha R."). Every shown review is a verified purchase.
- `/admin/reviews` lists everything (filter by rating) and removes inappropriate reviews.
