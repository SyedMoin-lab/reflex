`rx.clipboard` keeps handling pastes after a target element is removed and rendered again, for example in a dialog that is opened a second time, and no longer waits until every target exists.
