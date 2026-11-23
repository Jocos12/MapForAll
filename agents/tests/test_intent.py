"""Tests for list-vs-itinerary intent routing."""

from hodari.intent import ITINERARY_PLANNING, LIST_DISCOVERY, classify_intent


class TestClassifyIntent:
    def test_locate_restaurants_is_list(self):
        q = (
            "Please locate 4 restaurants near the stadium that will host "
            "the World Cup first match this year. I have a big budget"
        )
        assert classify_intent(q) == LIST_DISCOVERY

    def test_find_near_camp_nou_is_list(self):
        assert classify_intent("Find 4 restaurants near Camp Nou") == LIST_DISCOVERY

    def test_find_near_amahoro_is_list(self):
        assert classify_intent("find 2 restaurant near Amahoro stadium") == LIST_DISCOVERY

    def test_plan_afternoon_is_itinerary(self):
        assert (
            classify_intent("Plan a 3-hour lunch itinerary near Camp Nou")
            == ITINERARY_PLANNING
        )

    def test_food_tour_is_itinerary(self):
        assert classify_intent("Create a food tour in Dallas before the match") == ITINERARY_PLANNING

    def test_best_coffee_is_list(self):
        assert classify_intent("Best coffee shops near Lusail Stadium") == LIST_DISCOVERY

    def test_orchestrator_paraphrase_is_list(self):
        q = "4 high-end or fine dining restaurants near Camp Nou, Barcelona, with a big budget."
        assert classify_intent(q) == LIST_DISCOVERY


_NOTE = (
    "\n[User location: -2.47563, 28.90766]"
    "\n[Selected place on the map — the user just tapped this pin. Pronouns like \"it\" refer to this place."
    " name: Smart Restaurent. category: restaurant. local_business: yes. accessible: no.]"
)


def test_context_lines_do_not_decide_the_route():
    from hodari.intent import CHAT, classify_intent, typed_text

    assert typed_text("Hello" + _NOTE) == "Hello"
    assert classify_intent("Hello" + _NOTE) == CHAT
    assert classify_intent("Motrin" + _NOTE) == CHAT
    assert classify_intent("What is the bus fare in Kigali?" + _NOTE) == CHAT
    assert classify_intent("Restaurant" + _NOTE) == LIST_DISCOVERY


def test_looking_for_a_named_place_is_a_place_search():
    for text in ("Am looking for Auca", "Je cherche AUCA", "Where is KCC?", "Ndashaka isoko rya Kimironko"):
        assert classify_intent(text) == LIST_DISCOVERY, text
    assert classify_intent("Muraho") != LIST_DISCOVERY


def test_locate_me_is_not_a_place_search():
    from hodari.intent import CHAT
    from hodari.tools.query_intent import extract_search_intent

    assert classify_intent("Can you please locate me right now ?") == CHAT
    assert extract_search_intent("Can you please locate me right now ?").category != "market"
