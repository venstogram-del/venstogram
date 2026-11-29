import io
from datetime import datetime
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from sqlalchemy.orm import selectinload
from app.models.entities import UsernameOrder, User

async def generate_buyers_excel_bytes(db: AsyncSession) -> bytes:
    """
    Generates a beautifully formatted Excel report (.xlsx)
    containing all buyers of premium usernames, their full personal data,
    Telegram IDs, contact info, and payment details for the Director.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Покупатели Никнеймов"

    # Styling definitions
    title_font = Font(name="Segoe UI", size=15, bold=True, color="FFFFFF")
    title_fill = PatternFill(start_color="1E1B4B", end_color="1E1B4B", fill_type="solid") # Deep Indigo
    
    header_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="BE185D", end_color="BE185D", fill_type="solid") # Vensto Pink/Rose

    data_font = Font(name="Segoe UI", size=10)
    data_font_bold = Font(name="Segoe UI", size=10, bold=True)
    
    thin_border = Border(
        left=Side(style='thin', color='E2E8F0'),
        right=Side(style='thin', color='E2E8F0'),
        top=Side(style='thin', color='E2E8F0'),
        bottom=Side(style='thin', color='E2E8F0')
    )

    # 1. Title Banner
    ws.merge_cells("A1:N1")
    title_cell = ws["A1"]
    title_cell.value = f"VENSTOGRAM — РЕЕСТР ПОКУПАТЕЛЕЙ ПРЕМИУМ НИКНЕЙМОВ (Выгрузка: {datetime.now().strftime('%d.%m.%Y %H:%M')})"
    title_cell.font = title_font
    title_cell.fill = title_fill
    title_cell.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 40

    # 2. Header Row
    headers = [
        "№ Заказа",
        "Купленный Никнейм",
        "Цена ($ USD)",
        "Сумма (UZS)",
        "Telegram ID",
        "Telegram Никнейм",
        "Имя Покупателя",
        "Фамилия",
        "Отчество",
        "Дата / Год Рождения",
        "Пол",
        "Email",
        "Дата Покупки",
        "Статус Оплаты"
    ]

    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=2, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = thin_border

    ws.row_dimensions[2].height = 28

    # 3. Fetch Orders with Buyer info
    res = await db.execute(
        select(UsernameOrder)
        .options(selectinload(UsernameOrder.buyer), selectinload(UsernameOrder.listing))
        .order_by(desc(UsernameOrder.created_at))
    )
    orders = res.scalars().all()

    current_row = 3
    for ord_obj in orders:
        buyer: User = ord_obj.buyer
        
        # Determine status text
        status_map = {
            "approve": "Одобрено (Владелец) ✅",
            "approved": "Одобрено (Владелец) ✅",
            "pending": "В ожидании проверки ⏳",
            "reject": "Отклонено ❌",
            "rejected": "Отклонено ❌"
        }
        status_label = status_map.get(ord_obj.status, ord_obj.status)

        birth_info = ""
        if buyer:
            if buyer.birth_date:
                birth_info = buyer.birth_date
            elif buyer.birth_year:
                birth_info = f"{buyer.birth_year} г.р."

        row_data = [
            ord_obj.id,
            f"@{ord_obj.username}",
            ord_obj.price_usd or 500,
            f"{(ord_obj.price_uzs or 6500000.0):,.0f} сум",
            buyer.telegram_id if buyer else "—",
            f"@{buyer.username}" if (buyer and buyer.username) else "—",
            buyer.first_name if buyer else "—",
            buyer.last_name if (buyer and buyer.last_name) else "—",
            buyer.middle_name if (buyer and buyer.middle_name) else "—",
            birth_info or "—",
            buyer.gender if (buyer and buyer.gender) else "—",
            buyer.email if (buyer and buyer.email) else "—",
            ord_obj.created_at.strftime("%d.%m.%Y %H:%M") if ord_obj.created_at else "—",
            status_label
        ]

        for col_idx, val in enumerate(row_data, 1):
            cell = ws.cell(row=current_row, column=col_idx, value=val)
            cell.font = data_font_bold if col_idx in [1, 2, 3] else data_font
            cell.border = thin_border
            
            # Alignments
            if col_idx in [1, 3, 4, 5, 10, 11, 13]:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")

            # Alternate row background
            if current_row % 2 == 0:
                cell.fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")

        ws.row_dimensions[current_row].height = 22
        current_row += 1

    # Auto-adjust column widths
    from openpyxl.utils import get_column_letter
    for col_idx, col in enumerate(ws.columns, 1):
        max_len = 0
        col_letter = get_column_letter(col_idx)
        for cell in col:
            if cell.row == 1:
                continue
            val_str = str(cell.value or "")
            if len(val_str) > max_len:
                max_len = len(val_str)
        ws.column_dimensions[col_letter].width = max(max_len + 3, 14)

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output.getvalue()


async def generate_banned_users_excel_bytes(db: AsyncSession) -> bytes:
    """
    Generates a beautifully formatted Excel report (.xlsx)
    containing all banned users and violators (3-strikes),
    their Telegram IDs, usernames, email addresses, violation history,
    and ban reasons for the Admin/Director.
    (Plaintext passwords are strictly protected and never stored or exported).
    """
    from sqlalchemy import or_
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Реестр нарушителей"

    title_font = Font(name="Segoe UI", size=14, bold=True, color="FFFFFF")
    title_fill = PatternFill(start_color="881337", end_color="881337", fill_type="solid") # Dark Crimson / Burgundy
    
    header_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="991B1B", end_color="991B1B", fill_type="solid") # Deep Red

    data_font = Font(name="Segoe UI", size=10)
    data_font_bold = Font(name="Segoe UI", size=10, bold=True)
    banned_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid") # Light Red Warning Fill
    
    thin_border = Border(
        left=Side(style='thin', color='E2E8F0'),
        right=Side(style='thin', color='E2E8F0'),
        top=Side(style='thin', color='E2E8F0'),
        bottom=Side(style='thin', color='E2E8F0')
    )

    # 1. Title Banner
    ws.merge_cells("A1:L1")
    title_cell = ws["A1"]
    title_cell.value = f"VENSTOGRAM — РЕЕСТР ЗАБЛОКИРОВАННЫХ НАРУШИТЕЛЕЙ (Выгрузка: {datetime.now().strftime('%d.%m.%Y %H:%M')})"
    title_cell.font = title_font
    title_cell.fill = title_fill
    title_cell.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 40

    # 2. Header Row
    headers = [
        "№",
        "ID",
        "Telegram ID",
        "Никнейм (@username)",
        "Имя и Фамилия",
        "Email аккаунта",
        "Предупреждения (Страйки)",
        "Причина блокировки",
        "История нарушений",
        "Дата регистрации",
        "Последняя активность",
        "Текущий статус"
    ]

    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=2, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = thin_border

    ws.row_dimensions[2].height = 28

    # 3. Query all banned users or users with strikes
    res = await db.execute(
        select(User)
        .where(or_(User.is_banned == True, User.warnings_count > 0))
        .order_by(desc(User.warnings_count), desc(User.last_active))
    )
    banned_users = res.scalars().all()

    current_row = 3
    for idx, u in enumerate(banned_users, 1):
        full_name = f"{u.first_name} {u.last_name or ''}".strip()
        reg_date = u.created_at.strftime("%d.%m.%Y %H:%M") if u.created_at else "—"
        active_date = u.last_active.strftime("%d.%m.%Y %H:%M") if u.last_active else "—"
        strikes_text = f"{u.warnings_count or 0}/3"

        # Format warnings history
        history_items = []
        if isinstance(u.warnings_history, list):
            for h in u.warnings_history:
                if isinstance(h, dict):
                    strike_num = h.get("strike", "?")
                    h_reason = h.get("reason", "Нарушение")
                    h_date = h.get("date", "")[:10]
                    history_items.append(f"[{strike_num}/3 {h_date}] {h_reason}")
                elif isinstance(h, str):
                    history_items.append(h)
        history_str = " | ".join(history_items) if history_items else "—"

        status_text = "ЗАБЛОКИРОВАН ⛔" if u.is_banned else f"Предупреждение ({strikes_text}) ⚠️"

        row_data = [
            idx,
            u.id,
            u.telegram_id,
            f"@{u.username}" if u.username else f"user_{u.id}",
            full_name or "—",
            u.email or "Не привязан",
            strikes_text,
            u.ban_reason or "Превышен лимит предупреждений",
            history_str,
            reg_date,
            active_date,
            status_text
        ]

        for col_idx, val in enumerate(row_data, 1):
            cell = ws.cell(row=current_row, column=col_idx, value=val)
            cell.font = data_font_bold if col_idx in (1, 4, 7, 12) else data_font
            cell.border = thin_border
            cell.alignment = Alignment(
                horizontal="center" if col_idx in (1, 2, 3, 7, 10, 11, 12) else "left",
                vertical="center"
            )
            if u.is_banned:
                cell.fill = banned_fill
            elif current_row % 2 == 0:
                cell.fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")

        ws.row_dimensions[current_row].height = 24
        current_row += 1

    # Auto-adjust column widths
    from openpyxl.utils import get_column_letter
    for col_idx, col in enumerate(ws.columns, 1):
        max_len = 0
        col_letter = get_column_letter(col_idx)
        for cell in col:
            if cell.row == 1:
                continue
            val_str = str(cell.value or "")
            if len(val_str) > max_len:
                max_len = len(val_str)
        ws.column_dimensions[col_letter].width = min(max(max_len + 3, 14), 50)

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output.getvalue()


async def generate_all_users_excel_bytes(db: AsyncSession) -> bytes:
    """
    Generates a beautifully formatted Excel report (.xlsx)
    containing all registered users on the platform, their details,
    balance, verification status, and registration date for the Director.
    """
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Все пользователи"

    title_font = Font(name="Segoe UI", size=14, bold=True, color="FFFFFF")
    title_fill = PatternFill(start_color="1E1B4B", end_color="1E1B4B", fill_type="solid") # Deep Indigo
    
    header_font = Font(name="Segoe UI", size=11, bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="312E81", end_color="312E81", fill_type="solid") # Indigo 900

    data_font = Font(name="Segoe UI", size=10)
    data_font_bold = Font(name="Segoe UI", size=10, bold=True)
    banned_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")
    verified_fill = PatternFill(start_color="EFF6FF", end_color="EFF6FF", fill_type="solid")
    
    thin_border = Border(
        left=Side(style='thin', color='E2E8F0'),
        right=Side(style='thin', color='E2E8F0'),
        top=Side(style='thin', color='E2E8F0'),
        bottom=Side(style='thin', color='E2E8F0')
    )

    # 1. Fetch all registered users
    from sqlalchemy import or_
    res = await db.execute(
        select(User)
        .where(
            or_(
                (User.is_registered == True) & (User.password_hash.is_not(None)),
                User.telegram_id == 1477103854
            )
        )
        .order_by(desc(User.created_at))
    )
    users = res.scalars().all()
    total_users = len(users)

    # Title Banner
    ws.merge_cells("A1:P1")
    title_cell = ws["A1"]
    title_cell.value = f"VENSTOGRAM — РЕЕСТР ВСЕХ ПОЛЬЗОВАТЕЛЕЙ ПЛАТФОРМЫ (Всего: {total_users} чел. | Выгрузка: {datetime.now().strftime('%d.%m.%Y %H:%M')})"
    title_cell.font = title_font
    title_cell.fill = title_fill
    title_cell.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 40

    # 2. Header Row
    headers = [
        "№",
        "ID",
        "Telegram ID",
        "Никнейм (@username)",
        "Имя и Фамилия",
        "Отчество",
        "Пол",
        "Год / Дата Рождения",
        "Email",
        "Баланс (Монеты)",
        "Баланс (UZS)",
        "Роль",
        "Верификация",
        "Статус Аккаунта",
        "Дата Регистрации",
        "Последняя Активность"
    ]

    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=2, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = thin_border

    ws.row_dimensions[2].height = 28

    current_row = 3
    for idx, u in enumerate(users, 1):
        full_name = f"{u.first_name or ''} {u.last_name or ''}".strip()
        reg_date = u.created_at.strftime("%d.%m.%Y %H:%M") if u.created_at else "—"
        active_date = u.last_active.strftime("%d.%m.%Y %H:%M") if u.last_active else "—"
        
        birth_info = ""
        if u.birth_date:
            birth_info = u.birth_date
        elif u.birth_year:
            birth_info = f"{u.birth_year} г.р."

        role_labels = {
            "director": "👑 Директор",
            "developer": "💻 Разработчик",
            "it_admin": "⚙️ IT Admin",
            "moderator": "⚖️ Модератор",
            "admin": "🛡️ Администратор",
            "user": "👤 Пользователь"
        }
        role_text = role_labels.get(u.role, u.role or "Пользователь")

        status_text = "⛔ ЗАБЛОКИРОВАН" if u.is_banned else "🟢 Активен"
        verified_text = "✅ Да" if u.is_verified else "—"

        row_data = [
            idx,
            u.id,
            u.telegram_id or "—",
            f"@{u.username}" if u.username else f"user_{u.id}",
            full_name or "—",
            u.middle_name or "—",
            u.gender or "—",
            birth_info or "—",
            u.email or "—",
            f"{u.wallet_coins or 0:,} 🪙",
            f"{(u.wallet_uzs or 0.0):,.0f} сум",
            role_text,
            verified_text,
            status_text,
            reg_date,
            active_date
        ]

        for col_idx, val in enumerate(row_data, 1):
            cell = ws.cell(row=current_row, column=col_idx, value=val)
            cell.font = data_font_bold if col_idx in (1, 4, 10, 12, 14) else data_font
            cell.border = thin_border
            cell.alignment = Alignment(
                horizontal="center" if col_idx in (1, 2, 3, 7, 8, 10, 11, 12, 13, 14, 15, 16) else "left",
                vertical="center"
            )
            if u.is_banned:
                cell.fill = banned_fill
            elif u.is_verified:
                cell.fill = verified_fill
            elif current_row % 2 == 0:
                cell.fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")

        ws.row_dimensions[current_row].height = 24
        current_row += 1

    # Auto-adjust column widths
    from openpyxl.utils import get_column_letter
    for col_idx, col in enumerate(ws.columns, 1):
        max_len = 0
        col_letter = get_column_letter(col_idx)
        for cell in col:
            if cell.row == 1:
                continue
            val_str = str(cell.value or "")
            if len(val_str) > max_len:
                max_len = len(val_str)
        ws.column_dimensions[col_letter].width = min(max(max_len + 3, 13), 45)

    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return output.getvalue()


