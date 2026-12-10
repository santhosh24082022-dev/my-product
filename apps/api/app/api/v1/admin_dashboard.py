from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import require_admin
from app.api.v1.admin_orders import summaries
from app.db.session import get_db
from app.models import Order, Product, Role, User
from app.schemas.admin import DayRevenue, LowStockProduct, OverviewOut, StatusCount
from app.services.orders import CONFIRMED

router = APIRouter(prefix="/admin", tags=["admin-dashboard"], dependencies=[Depends(require_admin)])

LOW_STOCK = 5


@router.get("/overview", response_model=OverviewOut, summary="Dashboard numbers, all from live data")
def overview(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    confirmed = Order.status.in_(CONFIRMED)
    revenue = db.scalar(select(func.coalesce(func.sum(Order.total), 0)).where(confirmed)) or 0

    since30 = now - timedelta(days=30)
    revenue_30d = db.scalar(select(func.coalesce(func.sum(Order.total), 0)).where(confirmed, Order.created_at >= since30)) or 0

    by_status = [StatusCount(status=s, count=n) for s, n in db.execute(select(Order.status, func.count()).group_by(Order.status).order_by(Order.status))]
    counts = {s.status: s.count for s in by_status}

    # Daily series for the last 7 days (today included), zero-filled. Grouped in Python so it's identical on every database.
    days = [(now - timedelta(days=i)).date() for i in range(6, -1, -1)]
    series = {d: [0, 0] for d in days}
    window = datetime.combine(days[0], datetime.min.time(), tzinfo=timezone.utc)
    for o in db.scalars(select(Order).where(confirmed, Order.created_at >= window)):
        created = o.created_at if o.created_at.tzinfo else o.created_at.replace(tzinfo=timezone.utc)
        d = created.astimezone(timezone.utc).date()
        if d in series:
            series[d][0] += o.total
            series[d][1] += 1

    customers = db.scalar(select(func.count()).select_from(User).join(Role, Role.id == User.role_id).where(Role.name == "user")) or 0
    low = db.scalars(
        select(Product).where(Product.is_active.is_(True), Product.stock <= LOW_STOCK).order_by(Product.stock, Product.name).limit(8)
    ).all()
    recent = db.scalars(select(Order).order_by(Order.created_at.desc(), Order.id.desc()).options(selectinload(Order.items)).limit(6)).all()

    return OverviewOut(
        revenue=int(revenue),
        revenue_30d=int(revenue_30d),
        orders_total=sum(counts.values()),
        orders_pending=counts.get("pending", 0),
        customers=customers,
        products_active=db.scalar(select(func.count()).select_from(Product).where(Product.is_active.is_(True))) or 0,
        by_status=by_status,
        last_7_days=[DayRevenue(date=d.isoformat(), revenue=v[0], orders=v[1]) for d, v in series.items()],
        low_stock=[LowStockProduct(id=p.id, name=p.name, sku=p.sku, stock=p.stock) for p in low],
        recent_orders=summaries(db, recent),
    )
