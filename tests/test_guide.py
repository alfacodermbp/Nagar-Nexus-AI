from test_api import client, main
from unittest.mock import patch


def test_judge_isolation():
    with patch.object(main, "hits", main.Counter()):
        a, b = [client.post("guide", json={}).json()["session"] for _ in range(2)]

        def headers(role, session=a):
            return {"Authorization": "Bearer guide-" + role, "X-Nagar-Trial": session}

        fleet = client.get("drones", headers=headers("officer"))
        assert fleet.is_success and fleet.json()["devices"] == []
        for action in ("control", "simulate"):
            assert client.post(
                "drones/" + action, headers=headers("officer"), json={}
            ).status_code == 403

        for role in main.roles:
            data = client.get("complaints", headers=headers(role)).json()
            assert data["user"]["role"] == role and data["cases"]
        assert (
            client.post(
                "roles/citizen/admin", headers=headers("admin"), json={}
            ).status_code
            == 403
        )
        assert client.post(
            "vehicles/2/false", headers=headers("admin"), json={}
        ).is_success

        def available(key):
            return client.get("complaints", headers=headers("admin", key)).json()[
                "vehicles"
            ][1]["available"]

        assert not available(a) and available(b)
        assert client.post("guide/end", headers=headers("citizen"), json={}).is_success
        assert client.get("complaints", headers=headers("admin")).status_code == 401
        assert (
            client.get(
                "complaints", headers={"Authorization": "Bearer guide-admin"}
            ).status_code
            == 401
        )
