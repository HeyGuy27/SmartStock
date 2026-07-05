# SmartStock Use Case Diagram

תרשים זה מתאר את הפעולות (Use Cases) שהמשתמש יכול לבצע במערכת SmartStock, בהתבסס על מודלי הנתונים והיררכיית הרכיבים באפליקציה.

## תרשים Use Case

```mermaid
flowchart LR
    %% Actor Definition
    User([משתמש / מנהל חנות])

    %% System Boundary
    subgraph SmartStock Application [אפליקציית SmartStock]
        direction TB
        
        UC_Login(התחברות למערכת - Login)
        UC_Dashboard(צפייה בלוח הבקרה - Dashboard)
        UC_Inventory(ניהול מלאי - Inventory)
        UC_Restock(חידוש מלאי גלובלי - Global Restock)
        UC_Categories(סינון וניהול קטגוריות - Categories)
        UC_Promotions(ניהול מבצעים - Promotions)
        UC_Logs(צפייה בהיסטוריית פעולות - Activity Logs)
        UC_Reports(הפקת דוחות ונתוני ביקוש - Reports)
        UC_Settings(הגדרות מערכת - Settings)
        
        %% Sub-use cases for settings
        UC_SetTheme(שינוי ערכת נושא)
        UC_SetCurrency(שינוי מטבע)
        UC_SetDemo(הפעלת מצב הדגמה)
    end

    %% Relationships between Actor and Use Cases
    User --> UC_Login
    User --> UC_Dashboard
    User --> UC_Inventory
    User --> UC_Categories
    User --> UC_Promotions
    User --> UC_Logs
    User --> UC_Reports
    User --> UC_Settings

    %% Includes & Extends Relationships
    UC_Inventory -.->|<< extends >>| UC_Restock
    UC_Categories -.->|<< extends >>| UC_Inventory
    
    UC_Settings -.->|<< includes >>| UC_SetTheme
    UC_Settings -.->|<< includes >>| UC_SetCurrency
    UC_Settings -.->|<< includes >>| UC_SetDemo
    
    UC_Dashboard -.->|<< includes >>| UC_Restock
```

## הסבר על הפעולות במערכת

1. **התחברות למערכת (Login)**: גישה לאפליקציה מתאפשרת רק לאחר התחברות מוצלחת.
2. **צפייה בלוח הבקרה (Dashboard)**: קבלת סקירה כללית בעזרת נתוני `SalesDemandData` ומערכי נתונים אחרים. כולל אפשרות לביצוע חידוש מלאי גלובלי (`handleGlobalRestock`).
3. **ניהול מלאי (Inventory)**: ניהול פריטים (`InventoryItem`), מעקב אחר כמויות ונקודות סף להזמנה מחדש.
4. **ניהול קטגוריות (Categories)**: סינון פריטי המלאי לפי קטגוריות פעילות במערכת.
5. **ניהול מבצעים (Promotions)**: מעקב אחר מוצרים הנמצאים תחת קמפיינים או הנחות.
6. **צפייה ביומן פעילויות (Activity Logs)**: צפייה בתיעוד פעולות של משתמשים (כולל מזהה עובד, SKU שהשתנה, והמכשיר ממנו בוצעה הפעולה).
7. **הפקת דוחות (Reports)**: צפייה בנתונים, תחזיות וביקוש.
8. **הגדרות מערכת (Settings)**: 
    * שינוי מטבע תצוגה
    * בחירת ערכת נושא בהירה/כהה
    * כניסה למצב הדגמה (Demo Version) המאפשר סביבה בטוחה לניסויים.
