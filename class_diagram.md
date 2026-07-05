# SmartStock Class Diagram

This diagram visualizes the data entities and the React component hierarchy of the SmartStock application.

## 1. Data Models (Entities)

```mermaid
classDiagram
    class InventoryItem {
        +String id (SKU)
        +String name
        +String category
        +Number stock
        +Number threshold
        +String price
        +String img
        +String lastSoldDate
        +Number daysUnsold
        +Number revenuePotential
    }

    class ActivityLog {
        +Number id
        +String timestamp
        +String user
        +String empId
        +String action
        +String item
        +String sku
        +String change
        +String deviceId
        +String actionColor
        +String changeColor
    }

    class SalesDemandData {
        +String name
        +Number actual
        +Number predicted
    }

    class AppState {
        <<Global State>>
        +String currentPage
        +List~InventoryItem~ inventoryData
        +List~ActivityLog~ activityLogs
        +String activeCategoryFilter
        +Boolean isDemoMode
        +String currency
        +String theme
    }

    AppState "1" *-- "*" InventoryItem : contains
    AppState "1" *-- "*" ActivityLog : contains
    AppState "1" *-- "*" SalesDemandData : loads
```

## 2. Component Architecture

```mermaid
classDiagram
    %% Root File %%
    class App {
        <<Root>>
        -State currentPage
        -State inventoryData
        -State activityLogs
        -State theme
        -State currency
        -State isDemoMode
        +handleGlobalRestock() Returns Boolean
        +useEffect(Theme Logic)
    }

    class Sidebar {
        <<Navigation>>
        +String currentPage
        +Function setCurrentPage()
    }

    class Header {
        <<Layout Base>>
        +Icons (Search, Notifications)
    }

    class ErrorBoundary {
        <<Wrapper>>
        -State hasError
        +componentDidCatch()
    }

    %% Pages %%
    class Login {
        <<Page>>
        +Function setCurrentPage()
    }

    class Dashboard {
        <<Page>>
        +List inventoryData
        +List salesDemandData
        +Function handleGlobalRestock()
        +String currency
        +Boolean isDemoMode
    }

    class Inventory {
        <<Page>>
        +List inventoryData
        +Function setInventoryData()
        +String activeCategoryFilter
        +Function setActiveCategoryFilter()
        +String currency
    }

    class Promotions {
        <<Page>>
        +List inventoryData
        +String currency
    }

    class ActivityLogs {
        <<Page>>
        +List activityLogs
    }

    class Categories {
        <<Page>>
        +List inventoryData
        +Function setActiveCategoryFilter()
        +String currency
    }

    class Reports {
        <<Page>>
        +String currency
        +Boolean isDemoMode
    }

    class Settings {
        <<Page>>
        +Boolean isDemoMode
        +Function setIsDemoMode()
        +String currency
        +Function setCurrency()
        +String theme
        +Function setTheme()
    }

    %% Relationships and Routing %%
    App "1" --> "1" Sidebar : Renders
    App "1" --> "1" ErrorBoundary : Wraps Content
    
    %% ErrorBoundary isolates crashes for the router %%
    ErrorBoundary "1" *-- "1" Dashboard : Renders Conditionally
    ErrorBoundary "1" *-- "1" Inventory : Renders Conditionally
    ErrorBoundary "1" *-- "1" Promotions : Renders Conditionally
    ErrorBoundary "1" *-- "1" ActivityLogs : Renders Conditionally
    ErrorBoundary "1" *-- "1" Categories : Renders Conditionally
    ErrorBoundary "1" *-- "1" Reports : Renders Conditionally
    ErrorBoundary "1" *-- "1" Settings : Renders Conditionally
    
    App "1" --> "1" Login : Renders Conditionally (if not logged in)

    Dashboard ..> Header : Imports & Uses
    Inventory ..> Header : Imports & Uses
    Promotions ..> Header : Imports & Uses
    ActivityLogs ..> Header : Imports & Uses
    Categories ..> Header : Imports & Uses
    Reports ..> Header : Imports & Uses
    Settings ..> Header : Imports & Uses
```
