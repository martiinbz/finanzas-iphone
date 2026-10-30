import Foundation

enum CloudConfiguration {
    static let projectURL = URL(string: "https://oflerogsjjpjputcspcc.supabase.co")!
    // Publishable client key. Access to financial records is enforced by RLS and authenticated RPCs.
    static let publishableKey = "sb_publishable_WbNWqkOBhcuKwfTxTuW_kg_G3a496xE"
    static let authRedirectURL = URL(string: "misfinanzas://auth/callback")!
    static let recoveryRedirectURL = URL(string: "misfinanzas://auth/recovery")!
}
