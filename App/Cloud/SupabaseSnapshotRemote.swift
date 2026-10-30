import Foundation
import Supabase
import FinanceSync

/// Every request captures the authenticated token for the requested owner before it leaves the app.
final class SupabaseSnapshotRemote: SnapshotRemote {
    private let client: SupabaseClient
    private let network: URLSession

    init(client: SupabaseClient) {
        self.client = client
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 25
        configuration.timeoutIntervalForResource = 60
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        network = URLSession(configuration: configuration)
    }

    func fetch(userID: UUID) async throws -> RemoteSnapshot? {
        let token = try await token(for: userID)
        let base = CloudConfiguration.projectURL.appendingPathComponent("rest/v1/finance_snapshots")
        var components = URLComponents(url: base, resolvingAgainstBaseURL: false)!
        components.queryItems = [
            .init(name: "select", value: "user_id,payload,revision,updated_at"),
            .init(name: "user_id", value: "eq.\(userID.uuidString.lowercased())"),
            .init(name: "limit", value: "2")
        ]
        let request = authenticatedRequest(url: components.url!, token: token)
        let rows = try await execute(request)
        guard rows.count <= 1 else { throw CloudSyncError.invalid("El servidor devolvió más de un libro para la cuenta.") }
        guard let row = rows.first else { return nil }
        return try row.snapshot(owner: userID)
    }

    func save(userID: UUID, document: LedgerDocument, expectedRevision: Int64,
              requestID: UUID) async throws -> RemoteSnapshot {
        let token = try await token(for: userID)
        let payload = try JSONSerialization.jsonObject(with: document.data())
        var request = authenticatedRequest(
            url: CloudConfiguration.projectURL.appendingPathComponent("rest/v1/rpc/put_finance_snapshot"),
            token: token
        )
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "p_user_id": userID.uuidString.lowercased(), "p_payload": payload,
            "p_expected_revision": expectedRevision, "p_request_id": requestID.uuidString.lowercased()
        ])
        let rows = try await execute(request)
        guard rows.count == 1 else { throw CloudSyncError.invalid("El servidor no confirmó el guardado del libro.") }
        return try rows[0].snapshot(owner: userID)
    }

    private func token(for owner: UUID) async throws -> String {
        let session = try await client.auth.session
        guard session.user.id == owner else { throw CloudSyncError.noActiveUser }
        return session.accessToken
    }

    private func authenticatedRequest(url: URL, token: String) -> URLRequest {
        var request = URLRequest(url: url)
        request.setValue(CloudConfiguration.publishableKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        return request
    }

    private func execute(_ request: URLRequest) async throws -> [SnapshotRow] {
        let (data, response) = try await network.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard data.count <= 26_000_000 else { throw CloudSyncError.invalid("La respuesta supera el tamaño permitido.") }
        if !(200..<300).contains(http.statusCode) {
            let code = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["code"] as? String
            if code == "40001" { throw CloudSyncError.revisionConflict }
            if http.statusCode == 401 { throw CloudSyncError.invalid("La sesión ha caducado. Vuelve a iniciar sesión sin borrar los cambios pendientes.") }
            throw CloudSyncError.invalid("No se pudo sincronizar con el servidor (\(http.statusCode)). Tus datos locales se conservan.")
        }
        let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
        return try decoder.decode([SnapshotRow].self, from: data)
    }
}

private struct SnapshotRow: Decodable {
    let user_id: UUID
    let payload: LedgerDocument
    let revision: Int64
    let updated_at: String

    func snapshot(owner: UUID) throws -> RemoteSnapshot {
        guard user_id == owner else { throw CloudSyncError.invalid("El libro recibido no pertenece al usuario activo.") }
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let standard = ISO8601DateFormatter()
        guard let date = fractional.date(from: updated_at) ?? standard.date(from: updated_at) else {
            throw CloudSyncError.invalid("La fecha de confirmación del servidor no es válida.")
        }
        return RemoteSnapshot(document: payload, revision: revision, updatedAt: date)
    }
}
