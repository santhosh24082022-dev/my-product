from fastapi import APIRouter

from app.api.v1 import addresses, admin, admin_catalog, admin_dashboard, admin_engage, admin_orders, admin_users, auth, cart, catalog, orders, reviews

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(admin.router)
api_router.include_router(catalog.router)
api_router.include_router(admin_catalog.router)
api_router.include_router(cart.router)
api_router.include_router(addresses.router)
api_router.include_router(orders.router)
api_router.include_router(admin_orders.router)
api_router.include_router(admin_users.router)
api_router.include_router(admin_dashboard.router)
api_router.include_router(reviews.router)
api_router.include_router(admin_engage.router)
