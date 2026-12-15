import signal
from types import SimpleNamespace
from unittest.mock import MagicMock, Mock
from uuid import uuid4

import pytest
from cateringhub_core import worker
from cateringhub_orders.sales.management.commands.publish_events import Command
from pika.exceptions import AMQPConnectionError


@pytest.fixture
def broker(monkeypatch):
    context = MagicMock()
    connect = Mock(return_value=context)
    channel = Mock()
    publish = Mock(return_value=False)
    monkeypatch.setattr(worker, "connect", connect)
    monkeypatch.setattr(worker, "setup_channel", Mock(return_value=channel))
    monkeypatch.setattr(worker, "publish_one", publish)
    monkeypatch.setattr(worker, "close_old_connections", Mock())
    return SimpleNamespace(
        connect=connect,
        context=context,
        connection=context.__enter__.return_value,
        channel=channel,
        publish=publish,
    )


def request_stop():
    handler = signal.getsignal(signal.SIGTERM)
    handler(signal.SIGTERM, None)


def test_stop_during_delivery_finishes_ack_and_closes_connection(broker, monkeypatch):
    command = Command()
    previous = signal.getsignal(signal.SIGTERM)
    monkeypatch.setattr(worker, "decode_event", Mock(return_value=object()))
    monkeypatch.setattr(command, "apply_event", lambda event: request_stop())
    delivery = SimpleNamespace(routing_key="stock.reserved", delivery_tag=7)

    def deliver(time_limit):
        assert time_limit == 1
        assert broker.connection.process_data_events.call_count == 1
        command.receive(broker.channel, delivery, None, b"event")

    broker.connection.process_data_events.side_effect = deliver
    command.handle(consume=True, once=False, replay_order=None)

    broker.channel.basic_ack.assert_called_once_with(7)
    broker.context.__exit__.assert_called_once_with(None, None, None)
    broker.publish.assert_called_once()
    assert signal.getsignal(signal.SIGTERM) == previous


def test_stop_during_publish_skips_next_delivery(broker):
    def publish(*args, **kwargs):
        assert broker.publish.call_count == 1
        request_stop()
        return True

    broker.publish.side_effect = publish
    Command().handle(consume=True, once=False, replay_order=None)
    broker.connection.process_data_events.assert_not_called()
    broker.context.__exit__.assert_called_once_with(None, None, None)


def test_stop_while_broker_is_unavailable_does_not_retry(broker, monkeypatch):
    sleep = Mock()
    monkeypatch.setattr(worker.time, "sleep", sleep)

    def disconnected():
        assert broker.connect.call_count == 1
        request_stop()
        raise AMQPConnectionError()

    broker.connect.side_effect = disconnected
    Command().handle(consume=True, once=False, replay_order=None)
    sleep.assert_not_called()


def test_restore_signal_handler_on_unexpected_error(broker):
    previous = signal.getsignal(signal.SIGTERM)
    broker.publish.side_effect = RuntimeError("publish")
    with pytest.raises(RuntimeError, match="publish"):
        Command().handle(consume=True, once=False, replay_order=None)
    assert signal.getsignal(signal.SIGTERM) == previous


def test_one_off_commands_leave_signal_handling_unchanged(broker, monkeypatch):
    register = Mock()
    replay = Mock(return_value=1)
    monkeypatch.setattr(worker, "signal", SimpleNamespace(signal=register, SIGTERM=signal.SIGTERM))
    monkeypatch.setattr(worker, "replay_order", replay)
    order_id = uuid4()
    command = Command()
    command.handle(consume=False, once=True, replay_order=None)
    command.handle(consume=False, once=False, replay_order=order_id)
    register.assert_not_called()
    broker.publish.assert_called_once_with(
        broker.channel, command.outbox_model, defer_unroutable=False
    )
    replay.assert_called_once_with(broker.channel, command.outbox_model, order_id)
